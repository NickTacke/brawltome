import { describe, expect, test } from 'bun:test'
import type { Database } from '@brawltome/foundation'
import { silentLogger } from '@brawltome/foundation/testing'
import type { ActorAdmissionResult, AdmissionActor } from '@brawltome/request-admission'
import { createTelemetry, renderPrometheus } from '@brawltome/telemetry'
import { Hono } from 'hono'
import type { DiscordBotDependencies } from '../src/orpc/discord-bot'
import { createDiscordBotProcedures } from '../src/orpc/discord-bot'
import { createOrpcRoutes } from '../src/orpc/mount'
import { createOrpcRouter } from '../src/orpc/router'

const internalSecret = 'discord-bot-test-internal-secret-0123456789'
const discordInternalSecret = 'discord-bot-test-discord-secret-0123456789'
const discordUserId = '123456789012345678'
const now = Date.parse('2026-11-09T12:00:00.000Z')
const freshAt = new Date(now - 60_000)
const staleAt = new Date(now - 2 * 24 * 60 * 60 * 1_000)
const botHeaders = { 'x-internal-secret': internalSecret, 'x-discord-internal-secret': discordInternalSecret }

type HarnessOptions = { lastSuccessAt?: Date; actor?: ActorAdmissionResult }

function section(lastSuccessAt: Date) {
  return { checkedAt: lastSuccessAt, lastSuccessAt, checkProvenance: { source: 'v1-guild-stats', outcome: 'success' } }
}

function storedClan(lastSuccessAt: Date) {
  return {
    clanId: 77,
    clanName: 'Valhalla',
    clanCreateDate: new Date('2026-01-01T00:00:00.000Z'),
    clanXp: '10',
    clanLifetimeXp: '10',
    notice: null,
    tags: null,
    discordInviteCode: null,
    guildPoints: null,
    isRecruiting: null,
    profile: section(lastSuccessAt),
    roster: section(lastSuccessAt),
    members: [],
  }
}

function reservations(reserved: unknown[]) {
  const reservation = { outcome: 'reserved', operationId: crypto.randomUUID(), reservationToken: crypto.randomUUID() }

  const reserve = async (input: unknown) => {
    reserved.push(input)

    return reservation
  }

  return {
    takeOverPlayerRefresh: async () => ({ outcome: 'none' as const }),
    findActiveInteractivePlayerRefresh: async () => null,
    reserveInteractivePlayerRefresh: reserve,
    activateInteractivePlayerRefresh: async () => 'transitioned',
    rejectInteractivePlayerRefresh: async () => 'transitioned',
    findActiveClanRefresh: async () => null,
    reserveClanRefresh: reserve,
    activateClanRefresh: async () => 'transitioned',
    rejectClanRefresh: async () => 'transitioned',
  }
}

function createDependencies(options: HarnessOptions, admitted: AdmissionActor[], reserved: unknown[]) {
  const lastSuccessAt = options.lastSuccessAt ?? staleAt
  const sharedReservations = reservations(reserved)

  return {
    playerReferenceQueries: { byId: async () => ({ brawlhallaId: 7, name: 'Seven', aliases: [] }) },
    rankedPlayerQueries: { byId: async () => ({ lastSuccessAt }) },
    careerPlayerQueries: { byId: async () => ({ lastSuccessAt, snapshotSource: 'v0-player-snapshot' }) },
    playerRefreshReservations: sharedReservations,
    clanRepo: { getById: async () => storedClan(lastSuccessAt) },
    clanRefreshReservations: sharedReservations,
    requestAdmission: {
      admitActor: async (actor: AdmissionActor) => {
        admitted.push(actor)

        return options.actor ?? { outcome: 'admitted' }
      },
      hasActorReservation: async () => false,
    },
    verifyRefreshChallenge: async () => {
      throw new Error('a Discord refresh never asks for the challenge')
    },
    now: () => now,
  } as unknown as DiscordBotDependencies
}

function createHarness(options: HarnessOptions = {}) {
  const admitted: AdmissionActor[] = []
  const reserved: unknown[] = []
  const telemetry = createTelemetry({ service: 'api', drainIntervalMs: 0 })
  const discord = createDiscordBotProcedures(createDependencies(options, admitted, reserved))
  const router = createOrpcRouter([], { database: {} as Database, logger: silentLogger }, { discord })
  const app = new Hono()

  app.route('/', createOrpcRoutes({ telemetry, internalSecret, discordInternalSecret, router }))

  async function call(
    method: 'GET' | 'POST',
    path: string,
    body?: unknown,
    headers: Record<string, string> = botHeaders,
  ) {
    const init = body === undefined ? { method, headers } : { method, headers, body: JSON.stringify(body) }
    const response = await app.fetch(new Request(`http://api.test/v1${path}`, init))

    return { status: response.status, body: await response.json() }
  }

  return { call, admitted, reserved, app, metrics: () => renderPrometheus(telemetry.metrics.snapshot()) }
}

const routes = [
  ['GET', '/discord/ready', undefined],
  ['POST', '/discord/players/7/refresh', { discordUserId }],
  ['POST', '/discord/clans/77/refresh', { discordUserId }],
] as const

describe('Discord bot procedures', () => {
  test('answer the bot when it sends both secrets', async () => {
    const harness = createHarness()

    const answer = await harness.call('GET', '/discord/ready')

    expect(answer).toEqual({ status: 200, body: { status: 'ready' } })
  })

  for (const [method, path, body] of routes) {
    test(`${method} ${path} refuses callers without both secrets`, async () => {
      const harness = createHarness()

      const callers: Array<Record<string, string>> = [
        {},
        { 'x-internal-secret': internalSecret },
        { 'x-discord-internal-secret': discordInternalSecret },
      ]

      for (const headers of callers) {
        const answer = await harness.call(method, path, body, headers)

        expect(answer.status).toBe(403)
      }

      expect(harness.admitted).toEqual([])
    })
  }

  test('refuse everyone when the api has no Discord secret set', async () => {
    const telemetry = createTelemetry({ service: 'api', drainIntervalMs: 0 })
    const discord = createDiscordBotProcedures(createDependencies({}, [], []))
    const router = createOrpcRouter([], { database: {} as Database, logger: silentLogger }, { discord })
    const app = new Hono()

    app.route('/', createOrpcRoutes({ telemetry, internalSecret, router }))

    const response = await app.fetch(new Request('http://api.test/v1/discord/ready', { headers: botHeaders }))

    expect(response.status).toBe(403)
  })

  test('a stale player is refreshed and charged to the Discord user', async () => {
    const harness = createHarness()

    const answer = await harness.call('POST', '/discord/players/7/refresh', { discordUserId })

    expect(answer.status).toBe(200)

    expect(answer.body).toMatchObject({
      player: { brawlhallaId: 7, name: 'Seven' },
      refresh: { outcome: 'accepted', retry: { kind: 'poll', afterSeconds: 2 } },
    })

    expect(harness.admitted).toEqual([{ kind: 'discord', discordUserId }])

    expect(harness.reserved).toEqual([
      expect.objectContaining({ provenance: { source: 'discord', requestedBy: discordUserId } }),
    ])

    expect(harness.metrics()).toContain('kind="player",outcome="accepted",source="discord"')
  })

  test('a fresh player needs no refresh and costs the Discord user nothing', async () => {
    const harness = createHarness({ lastSuccessAt: freshAt })

    const answer = await harness.call('POST', '/discord/players/7/refresh', { discordUserId })

    expect(answer.body.refresh).toEqual({ outcome: 'notNeeded', retry: { kind: 'none' } })
    expect(harness.admitted).toEqual([])
  })

  test('a Discord user over the admission limit is refused with the wait', async () => {
    const harness = createHarness({ actor: { outcome: 'rate-limited', retryAfterSeconds: 120 } })

    const answer = await harness.call('POST', '/discord/players/7/refresh', { discordUserId })

    expect(answer.body.refresh).toEqual({ outcome: 'rateLimited', retry: { kind: 'after', afterSeconds: 120 } })
  })

  test('a stale clan is refreshed and charged to the Discord user', async () => {
    const harness = createHarness()

    const answer = await harness.call('POST', '/discord/clans/77/refresh', { discordUserId })

    expect(answer.status).toBe(200)

    expect(answer.body).toMatchObject({
      clan: { clanId: 77, clanName: 'Valhalla' },
      refresh: { outcome: 'accepted', retry: { kind: 'poll', afterSeconds: 2 } },
    })

    expect(harness.admitted).toEqual([{ kind: 'discord', discordUserId }])

    expect(harness.reserved).toEqual([
      expect.objectContaining({ provenance: { source: 'discord', requestedBy: discordUserId } }),
    ])
  })

  test('a Discord clan user over the admission limit is refused with the wait', async () => {
    const harness = createHarness({ actor: { outcome: 'rate-limited', retryAfterSeconds: 60 } })

    const answer = await harness.call('POST', '/discord/clans/77/refresh', { discordUserId })

    expect(answer.body.refresh).toEqual({ outcome: 'rateLimited', retry: { kind: 'after', afterSeconds: 60 } })
  })

  test('a refresh without a valid Discord user id is refused before anyone is charged', async () => {
    const harness = createHarness()

    const answer = await harness.call('POST', '/discord/players/7/refresh', { discordUserId: 'not-a-snowflake' })

    expect(answer.status).toBe(400)
    expect(harness.admitted).toEqual([])
  })

  test('the OpenAPI document asks for both secrets together', async () => {
    const harness = createHarness()
    const response = await harness.app.fetch(new Request('http://api.test/openapi.json'))
    const document = (await response.json()) as { paths: Record<string, Record<string, { security?: unknown }>> }

    expect(document.paths['/discord/players/{id}/refresh']?.post?.security).toEqual([
      { internalSecret: [], discordInternalSecret: [] },
    ])
  })
})

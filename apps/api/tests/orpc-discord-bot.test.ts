import { describe, expect, test } from 'bun:test'
import type { Database } from '@brawltome/foundation'
import { silentLogger } from '@brawltome/foundation/testing'
import { createTelemetry, renderPrometheus } from '@brawltome/telemetry'
import type { DiscordBotDependencies } from '../src/orpc/discord-bot'
import { createDiscordBotProcedures } from '../src/orpc/discord-bot'
import { createOrpcRouter } from '../src/orpc/router'
import { createRouterApp } from './fixtures/router-app'
import type { RefreshFakeOptions } from './fixtures/visitor-refreshes'
import { createRefreshFakes, freshAt } from './fixtures/visitor-refreshes'

const internalSecret = 'discord-bot-test-internal-secret-0123456789'
const discordInternalSecret = 'discord-bot-test-discord-secret-0123456789'
const discordUserId = '123456789012345678'
const botHeaders = { 'x-internal-secret': internalSecret, 'x-discord-internal-secret': discordInternalSecret }

function createProcedures(dependencies: ReturnType<typeof createRefreshFakes>['dependencies']) {
  return createDiscordBotProcedures({
    ...dependencies,
    verifyRefreshChallenge: async () => {
      throw new Error('a Discord refresh never asks for the challenge')
    },
  } as unknown as DiscordBotDependencies)
}

function createHarness(options: RefreshFakeOptions = {}) {
  const { dependencies, admitted, reserved } = createRefreshFakes(options)
  const telemetry = createTelemetry({ service: 'api', drainIntervalMs: 0 })
  const discord = createProcedures(dependencies)
  const router = createOrpcRouter([], { database: {} as Database, logger: silentLogger }, { discord })
  const app = createRouterApp({ telemetry, internalSecret, discordInternalSecret, router })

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
    const discord = createProcedures(createRefreshFakes().dependencies)
    const router = createOrpcRouter([], { database: {} as Database, logger: silentLogger }, { discord })
    const app = createRouterApp({ internalSecret, router })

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

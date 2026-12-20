import { describe, expect, test } from 'bun:test'
import type { Telemetry } from '@brawltome/telemetry'
import { createTelemetry, renderPrometheus } from '@brawltome/telemetry'
import { call } from '@orpc/server'
import type { OrpcContext } from '../src/orpc/context'
import type { DiscordBotDependencies } from '../src/orpc/discord-bot'
import { createDiscordBotProcedures } from '../src/orpc/discord-bot'
import type { VisitorRefreshDependencies } from '../src/orpc/visitor-refresh'
import { createVisitorRefreshProcedures } from '../src/orpc/visitor-refresh'

const refreshTrustSecret = 'clan-refresh-test-trust-secret-0123456789'
const discordUserId = '123456789012345678'
const longAgo = new Date(0)

function section(source: string, lastSuccessAt: Date) {
  const provenance = { source, outcome: 'success' }

  return { checkedAt: lastSuccessAt, checkProvenance: provenance, lastSuccessAt, lastSuccessProvenance: provenance }
}

function storedClan(profileSuccess: Date, rosterSuccess: Date) {
  return {
    clanId: 77,
    clanName: 'Cached',
    clanCreateDate: new Date('2026-01-01T00:00:00.000Z'),
    clanXp: '900719925474099312345',
    clanLifetimeXp: '1801439850948198711110',
    notice: '',
    tags: [],
    discordInviteCode: '',
    guildPoints: '0',
    isRecruiting: false,
    profile: section('v1-guild-stats', profileSuccess),
    roster: section('v1-guild-members', rosterSuccess),
    members: [],
  }
}

type HarnessOptions = {
  isActive?: boolean
  isActorLimited?: boolean
  verification?: 'valid' | 'invalid' | 'unavailable'
  profileSuccess?: Date
  rosterSuccess?: Date
  now?: number
  telemetry?: Telemetry
}

function createHarness(options: HarnessOptions = {}) {
  const calls = { reserve: 0, actor: 0 }
  const activeDedupeKeys: string[] = []
  const reservedDedupeKeys: string[] = []
  const operationId = crypto.randomUUID()
  const clan = storedClan(options.profileSuccess ?? longAgo, options.rosterSuccess ?? longAgo)

  const dependencies = {
    clanRepo: { getById: async () => clan },
    clanRefreshReservations: {
      findActiveClanRefresh: async (dedupeKey: string) => {
        activeDedupeKeys.push(dedupeKey)

        return options.isActive ? { operationId, awaitingAdmission: false, reservationExpired: false } : null
      },
      reserveClanRefresh: async (input: { dedupeKey: string }) => {
        calls.reserve++
        reservedDedupeKeys.push(input.dedupeKey)

        return { outcome: 'reserved', operationId, reservationToken: crypto.randomUUID() } as const
      },
      activateClanRefresh: async () => 'transitioned' as const,
      rejectClanRefresh: async () => 'transitioned' as const,
    },
    requestAdmission: {
      admitActor: async () => {
        calls.actor++

        return options.isActorLimited
          ? ({ outcome: 'rate-limited', retryAfterSeconds: 12 } as const)
          : ({ outcome: 'admitted' } as const)
      },
      hasActorReservation: async () => false,
    },
    verifyRefreshChallenge: async () => options.verification ?? 'invalid',
    refreshTrustSecret,
    now: () => options.now ?? Date.now(),
  } as unknown as VisitorRefreshDependencies & DiscordBotDependencies

  const context: OrpcContext = {
    telemetry: options.telemetry ?? createTelemetry({ service: 'api', drainIntervalMs: 0 }),
    clientIp: '203.0.113.1',
    userAgent: '',
    isBot: false,
    isInternalCaller: true,
    isDiscordBot: true,
  }

  const visitor = createVisitorRefreshProcedures(dependencies)
  const discord = createDiscordBotProcedures(dependencies)

  return {
    calls,
    operationId,
    activeDedupeKeys,
    reservedDedupeKeys,
    refreshForVisitor: (input: { turnstileToken?: string; refreshTrust?: string } = {}) =>
      call(visitor.clan, { id: 77, ...input }, { context }),
    refreshForDiscord: () => call(discord.refreshClan, { id: 77, discordUserId }, { context }),
  }
}

async function grantedTrust(): Promise<{ refreshTrust?: string }> {
  const answer = await createHarness({ verification: 'valid' }).refreshForVisitor({ turnstileToken: 'answer' })

  return { refreshTrust: answer.refreshTrust ?? undefined }
}

describe('a clan refresh asked for over oRPC', () => {
  test('lets a visitor wait on a refresh already running, before any challenge or charge', async () => {
    const harness = createHarness({ isActive: true })

    expect(await harness.refreshForVisitor()).toMatchObject({
      refresh: { outcome: 'alreadyRefreshing', operationId: harness.operationId },
    })

    expect(harness.calls).toEqual({ reserve: 0, actor: 0 })
  })

  test('joins another refresh once the roster turns stale too, with the same stored times', async () => {
    const stored = {
      profileSuccess: new Date('2026-08-10T00:00:00.000Z'),
      rosterSuccess: new Date('2026-08-10T01:00:00.000Z'),
    }

    const trusted = await grantedTrust()
    const profileOnly = createHarness({ ...stored, now: Date.parse('2026-08-10T01:30:00.000Z') })
    const profileAndRoster = createHarness({ ...stored, now: Date.parse('2026-08-10T02:30:00.000Z') })

    await profileOnly.refreshForVisitor(trusted)
    await profileAndRoster.refreshForVisitor(trusted)

    expect(profileOnly.activeDedupeKeys).toEqual(profileOnly.reservedDedupeKeys)
    expect(profileAndRoster.activeDedupeKeys).toEqual(profileAndRoster.reservedDedupeKeys)
    expect(profileOnly.reservedDedupeKeys[0]).not.toBe(profileAndRoster.reservedDedupeKeys[0])
  })

  test('counts each refresh outcome by source', async () => {
    const telemetry = createTelemetry({ service: 'api', drainIntervalMs: 0 })
    const trusted = await grantedTrust()

    await createHarness({ telemetry, isActive: true }).refreshForVisitor()
    await createHarness({ telemetry, isActorLimited: true }).refreshForVisitor(trusted)
    await createHarness({ telemetry }).refreshForVisitor()
    await createHarness({ telemetry }).refreshForVisitor(trusted)
    await createHarness({ telemetry }).refreshForDiscord()

    const output = renderPrometheus(telemetry.metrics.snapshot())

    const line = (outcome: string, source = 'interactive-api') =>
      `refresh_requests_total{kind="clan",outcome="${outcome}",source="${source}"} 1`

    expect(output).toContain(line('alreadyRefreshing'))
    expect(output).toContain(line('rateLimited'))
    expect(output).toContain(line('verificationRequired'))
    expect(output).toContain(line('accepted'))
    expect(output).toContain(line('accepted', 'discord'))
  })
})

import { describe, expect, test } from 'bun:test'
import type { PlayerRefreshReservations } from '@brawltome/player'
import type { ActorAdmissionResult } from '@brawltome/request-admission'
import type { Telemetry } from '@brawltome/telemetry'
import { createTelemetry, renderPrometheus } from '@brawltome/telemetry'
import { call } from '@orpc/server'
import type { OrpcContext } from '../src/orpc/context'
import type { DiscordBotDependencies } from '../src/orpc/discord-bot'
import { createDiscordBotProcedures } from '../src/orpc/discord-bot'
import type { VisitorRefreshDependencies } from '../src/orpc/visitor-refresh'
import { createVisitorRefreshProcedures } from '../src/orpc/visitor-refresh'

const refreshTrustSecret = 'player-refresh-test-trust-secret-0123456789'
const discordUserId = '123456789012345678'
const now = Date.parse('2026-08-10T12:00:00.000Z')
const freshAt = new Date(now - 60_000)

type HarnessOptions = {
  rankedLastSuccess?: Date | null
  careerLastSuccess?: Date | null
  careerSnapshotSource?: 'v0-player-snapshot' | 'legacy-v2'
  activeOperationId?: string
  // the active refresh was admitted, but its activation never ran
  activeAwaitingAdmission?: boolean
  actor?: ActorAdmissionResult
  verification?: 'valid' | 'invalid' | 'unavailable'
  now?: number
  telemetry?: Telemetry
}

function createHarness(options: HarnessOptions = {}) {
  const calls = { verify: 0, actor: 0, activate: 0 }
  const activeLookups: Array<{ dedupeKey: string; brawlhallaId: number }> = []
  const reserved: unknown[] = []
  const operationId = crypto.randomUUID()

  const playerRefreshReservations: PlayerRefreshReservations = {
    takeOverPlayerRefresh: async () => ({ outcome: 'none' as const }),
    findActiveInteractivePlayerRefresh: async (dedupeKey, brawlhallaId) => {
      activeLookups.push({ dedupeKey, brawlhallaId })

      if (!options.activeOperationId) {
        return null
      }

      const isAwaiting = options.activeAwaitingAdmission ?? false

      return {
        operationId: options.activeOperationId,
        awaitingAdmission: isAwaiting,
        reservationExpired: isAwaiting,
        fit: 'attach' as const,
      }
    },
    reserveInteractivePlayerRefresh: async (input) => {
      reserved.push(input)

      return { outcome: 'reserved', operationId, reservationToken: crypto.randomUUID() }
    },
    activateInteractivePlayerRefresh: async () => {
      calls.activate++

      return 'transitioned'
    },
    activateAdmittedInteractivePlayerRefresh: async () => {
      calls.activate++

      return 'transitioned'
    },
    rejectInteractivePlayerRefresh: async () => 'transitioned',
    rejectExpiredInteractivePlayerRefresh: async () => 'transitioned',
  }

  const dependencies = {
    playerReferenceQueries: { byId: async () => ({ brawlhallaId: 42, name: 'Cached Ada', aliases: [] }) },
    rankedPlayerQueries: {
      byId: async () => (options.rankedLastSuccess ? { lastSuccessAt: options.rankedLastSuccess } : null),
    },
    careerPlayerQueries: {
      byId: async () =>
        options.careerLastSuccess
          ? { lastSuccessAt: options.careerLastSuccess, snapshotSource: options.careerSnapshotSource ?? null }
          : null,
    },
    playerRefreshReservations,
    requestAdmission: {
      admitActor: async () => {
        calls.actor++

        return options.actor ?? { outcome: 'admitted' }
      },
      hasActorReservation: async () => options.activeAwaitingAdmission ?? false,
    },
    verifyRefreshChallenge: async () => {
      calls.verify++

      return options.verification ?? 'invalid'
    },
    refreshTrustSecret,
    now: () => options.now ?? now,
  } as unknown as VisitorRefreshDependencies & DiscordBotDependencies

  const context: OrpcContext = {
    telemetry: options.telemetry ?? createTelemetry({ service: 'api', drainIntervalMs: 0 }),
    clientIp: '203.0.113.42',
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
    activeLookups,
    reserved,
    refreshForVisitor: (input: { turnstileToken?: string; refreshTrust?: string } = {}) =>
      call(visitor.player, { id: 42, ...input }, { context }),
    refreshForDiscord: () => call(discord.refreshPlayer, { id: 42, discordUserId }, { context }),
  }
}

async function grantedTrust(): Promise<{ refreshTrust?: string }> {
  const answer = await createHarness({ verification: 'valid' }).refreshForVisitor({ turnstileToken: 'answer' })

  return { refreshTrust: answer.refreshTrust ?? undefined }
}

describe('a player refresh asked for over oRPC', () => {
  test('refreshes only the ranked section when only its last success is old', async () => {
    const harness = createHarness({ rankedLastSuccess: null, careerLastSuccess: freshAt })

    expect(await harness.refreshForDiscord()).toMatchObject({ refresh: { outcome: 'accepted' } })
    expect(harness.reserved).toEqual([expect.objectContaining({ brawlhallaId: 42, staleSections: ['ranked'] })])

    const fresh = createHarness({ rankedLastSuccess: freshAt, careerLastSuccess: freshAt })

    expect(await fresh.refreshForDiscord()).toMatchObject({ refresh: { outcome: 'notNeeded' } })
    expect(fresh.reserved).toEqual([])
  })

  test('refreshes only the stats section when only the career is old', async () => {
    const harness = createHarness({ rankedLastSuccess: freshAt, careerLastSuccess: null })

    expect(await harness.refreshForDiscord()).toMatchObject({ refresh: { outcome: 'accepted' } })
    expect(harness.reserved).toEqual([expect.objectContaining({ staleSections: ['stats'] })])
  })

  test('always refreshes an imported career snapshot', async () => {
    const harness = createHarness({
      rankedLastSuccess: freshAt,
      careerLastSuccess: freshAt,
      careerSnapshotSource: 'legacy-v2',
    })

    expect(await harness.refreshForDiscord()).toMatchObject({ refresh: { outcome: 'accepted' } })
    expect(harness.reserved).toEqual([expect.objectContaining({ staleSections: ['stats'] })])
  })

  test('joins another refresh once a second section turns stale, with the same stored times', async () => {
    const lastSuccess = new Date('2026-08-10T00:00:00.000Z')
    const activeOperationId = crypto.randomUUID()
    const sections = { rankedLastSuccess: lastSuccess, careerLastSuccess: lastSuccess, activeOperationId }
    const rankedOnly = createHarness({ ...sections, now: Date.parse('2026-08-10T02:00:00.000Z') })
    const rankedAndCareer = createHarness({ ...sections, now: Date.parse('2026-08-10T13:00:00.000Z') })

    await rankedOnly.refreshForVisitor()
    await rankedAndCareer.refreshForVisitor()

    expect(rankedOnly.activeLookups[0]?.dedupeKey).not.toBe(rankedAndCareer.activeLookups[0]?.dedupeKey)
  })

  test('lets a visitor wait on a refresh already running, before any challenge', async () => {
    const activeOperationId = crypto.randomUUID()
    const harness = createHarness({ activeOperationId })

    expect(await harness.refreshForVisitor()).toEqual({
      refresh: {
        outcome: 'alreadyRefreshing',
        operationId: activeOperationId,
        retry: { kind: 'poll', afterSeconds: 2 },
      },
      refreshTrust: null,
    })

    expect(harness.calls.verify).toBe(0)
    expect(harness.activeLookups.map(({ brawlhallaId }) => brawlhallaId)).toEqual([42])
  })

  test('activates a refresh admitted before a crash without charging the visitor again', async () => {
    const activeOperationId = crypto.randomUUID()
    const harness = createHarness({ activeOperationId, activeAwaitingAdmission: true })

    expect(await harness.refreshForVisitor()).toMatchObject({
      refresh: { outcome: 'alreadyRefreshing', operationId: activeOperationId },
    })

    expect(harness.calls.activate).toBe(1)
    expect(harness.calls.actor).toBe(0)
  })

  test('asks the visitor to come back when the challenge cannot be checked', async () => {
    const harness = createHarness({ verification: 'unavailable' })

    expect(await harness.refreshForVisitor({ turnstileToken: 'token' })).toEqual({
      refresh: { outcome: 'temporarilyUnavailable', retry: { kind: 'after', afterSeconds: 30 } },
      refreshTrust: null,
    })
  })

  test('counts each refresh outcome by source', async () => {
    const telemetry = createTelemetry({ service: 'api', drainIntervalMs: 0 })

    const trusted = await grantedTrust()

    await createHarness({ telemetry, rankedLastSuccess: freshAt, careerLastSuccess: freshAt }).refreshForVisitor()
    await createHarness({ telemetry, verification: 'invalid' }).refreshForVisitor()
    await createHarness({ telemetry, verification: 'unavailable' }).refreshForVisitor({ turnstileToken: 't' })

    const limited = { telemetry, actor: { outcome: 'rate-limited', retryAfterSeconds: 5 } } as const

    await createHarness(limited).refreshForVisitor(trusted)

    await createHarness({ telemetry }).refreshForVisitor(trusted)
    await createHarness({ telemetry }).refreshForVisitor(trusted)
    await createHarness({ telemetry, activeOperationId: crypto.randomUUID() }).refreshForVisitor()
    await createHarness({ telemetry }).refreshForDiscord()

    const output = renderPrometheus(telemetry.metrics.snapshot())

    const count = (outcome: string, source = 'interactive-api') =>
      output.match(
        new RegExp(`^refresh_requests_total\\{kind="player",outcome="${outcome}",source="${source}"\\} (\\d+)$`, 'm'),
      )?.[1]

    expect(count('notNeeded')).toBe('1')
    expect(count('verificationRequired')).toBe('1')
    expect(count('temporarilyUnavailable')).toBe('1')
    expect(count('rateLimited')).toBe('1')
    expect(count('accepted')).toBe('2')
    expect(count('alreadyRefreshing')).toBe('1')
    expect(count('accepted', 'discord')).toBe('1')
    expect(telemetry.stats().seriesDropped).toBe(0)
  })
})

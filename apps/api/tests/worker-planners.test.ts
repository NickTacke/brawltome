import { describe, expect, test } from 'bun:test'
import { createTelemetry } from '@brawltome/telemetry'
import { createRuntimeTelemetry } from '../src/telemetry'
import { plannerNames } from '../src/worker/planner-names'
import type { PlannerDependencies } from '../src/worker/planners'
import { createPlanners, runPlanners } from '../src/worker/planners'

const idleTelemetry = createTelemetry({ service: 'worker', drainIntervalMs: 0 })

type Call = [string, ...unknown[]]

type FakeOptions = {
  awaitingRefreshes?: string[]
  reservedRefreshes?: string[]
  monitoring?: { created: number; retired: number }
  failMonitoring?: boolean
  failFirstSchedule?: boolean
  retentionEnabled?: boolean
  deepCrawlEnabled?: boolean
  scheduleOutcome?: string
}

function createFakes(options: FakeOptions = {}) {
  const calls: Call[] = []
  const logs: Array<{ event: string; fields: unknown }> = []
  let scheduleFailures = options.failFirstSchedule ? 1 : 0

  const scheduleStore = (name: string) => async (argument: unknown) => {
    calls.push([name, argument])

    if (scheduleFailures > 0) {
      scheduleFailures--
      throw new Error('schedule store unavailable')
    }

    return { outcome: options.scheduleOutcome ?? 'created' }
  }

  const dependencies: PlannerDependencies = {
    operations: {
      listAwaitingInteractiveRefreshes: async () => options.awaitingRefreshes ?? [],
      activateAdmittedInteractiveRefresh: async (operationId) => {
        calls.push(['activate', operationId])

        return 'transitioned'
      },
      rejectExpiredInteractiveRefresh: async (operationId) => {
        calls.push(['reject', operationId])

        return 'transitioned'
      },
    },
    actorAdmission: {
      hasActorReservation: async (operationId) => (options.reservedRefreshes ?? []).includes(operationId),
    },
    primaryMonitoring: {
      readSnapshot: async () => ({ observedAt: new Date(0), targets: [] }),
      reconcile: async () => {
        calls.push(['reconcile-primary-monitoring'])

        if (options.failMonitoring) {
          throw new Error('monitoring unavailable')
        }

        return options.monitoring ?? { created: 0, retired: 0 }
      },
    },
    discovery: {
      tick: async () => {
        calls.push(['discovery'])

        return 19
      },
    },
    nameVerification: {
      tick: async () => {
        calls.push(['name-verification'])

        return 7
      },
    },
    freshness: {
      tick: async () => {
        calls.push(['freshness'])

        return 11
      },
    },
    rankedCoverage: {
      tick: async () => {
        calls.push(['ranked-coverage'])

        return 13
      },
    },
    hourlyGames: {
      tick: async () => {
        calls.push(['hourly-games'])

        return 23
      },
    },
    ladderDays: {
      tick: async () => {
        calls.push(['ladder-days'])

        return 29
      },
    },
    operationRetention: {
      tick: async () => {
        calls.push(['operation-retention'])

        return 17
      },
    },
    refreshEffects: {
      tick: async () => {
        calls.push(['refresh-effects'])

        return 31
      },
    },
    schedules: {
      store: {
        leaderboard: scheduleStore('leaderboard-schedule'),
        retention: scheduleStore('retention-schedule'),
        disableRetention: scheduleStore('disable-retention'),
        deepCrawl: scheduleStore('deep-crawl-schedule'),
        disableDeepCrawl: scheduleStore('disable-deep-crawl'),
        clanWeeklySnapshot: scheduleStore('clan-weekly-snapshot-schedule'),
        clanLeaderboard: scheduleStore('clan-leaderboard-schedule'),
        clanLeaderboardRefresh: scheduleStore('clan-leaderboard-refresh-schedule'),
        seasonPicks: scheduleStore('season-picks-schedule'),
      },
      leaderboard: [{ scheduleKey: 'rankings:1v1:v1' }, { scheduleKey: 'rankings:2v2:v1' }] as never,
      rankingRetention: {
        config: { enabled: options.retentionEnabled ?? true, retentionHours: 48, maxGenerations: 6 },
        definition: { scheduleKey: 'rankings:retention:v1' } as never,
      },
      deepCrawl: {
        config: { enabled: options.deepCrawlEnabled ?? true, intervalMs: 3_600_000 },
        definitions: [{ scheduleKey: 'rankings:1v1:deep:EU' }] as never,
      },
      clanWeeklySnapshot: {
        scheduleKey: 'clans:weekly-snapshot:v1',
        firstDueAt: '2026-12-30T10:30:00.000Z',
      } as never,
      clanLeaderboard: { scheduleKey: 'clans:leaderboard:v1' } as never,
      clanLeaderboardRefresh: { scheduleKey: 'clans:leaderboard-refresh:v1' } as never,
      seasonPicks: { scheduleKey: 'statistics:season-picks:v1' } as never,
    },
    telemetry: { logger: { info: (event, fields) => logs.push({ event, fields }) } },
  }

  return { dependencies, calls, logs }
}

function callNames(calls: Call[]): string[] {
  return calls.map(([name]) => name)
}

describe('worker planners', () => {
  test('runs every planner on each tick', async () => {
    const { dependencies } = createFakes({
      awaitingRefreshes: ['refresh-1', 'refresh-2'],
      reservedRefreshes: ['refresh-1', 'refresh-2'],
      monitoring: { created: 3, retired: 4 },
    })

    const planners = createPlanners(dependencies)

    expect(planners.map(({ name }) => name)).toEqual([...plannerNames])

    // 2 activated + 7 monitoring + 19 discovery + 7 name verification + 11 freshness + 13 coverage
    // + 8 schedules + 23 recorded hours + 29 ladders + 17 pruned + 31 effects
    expect(await runPlanners(planners, idleTelemetry)).toBe(2 + 7 + 19 + 7 + 11 + 13 + 8 + 23 + 29 + 17 + 31)
    // the schedules are already in place on the second tick
    expect(await runPlanners(planners, idleTelemetry)).toBe(2 + 7 + 19 + 7 + 11 + 13 + 23 + 29 + 17 + 31)
  })

  test('runs the planners in a fixed order', async () => {
    const { dependencies, calls } = createFakes({ awaitingRefreshes: ['refresh-1'], reservedRefreshes: ['refresh-1'] })

    await runPlanners(createPlanners(dependencies), idleTelemetry)

    expect(callNames(calls)).toEqual([
      'activate',
      'reconcile-primary-monitoring',
      'discovery',
      'name-verification',
      'freshness',
      'ranked-coverage',
      'leaderboard-schedule',
      'leaderboard-schedule',
      'retention-schedule',
      'deep-crawl-schedule',
      'clan-weekly-snapshot-schedule',
      'clan-leaderboard-schedule',
      'clan-leaderboard-refresh-schedule',
      'season-picks-schedule',
      'hourly-games',
      'ladder-days',
      'operation-retention',
      'refresh-effects',
    ])
  })

  test('activates the admitted interactive refreshes and rejects the others', async () => {
    const { dependencies, calls } = createFakes({
      awaitingRefreshes: ['refresh-1', 'refresh-2'],
      reservedRefreshes: ['refresh-2'],
    })

    const [interactiveAdmissions] = createPlanners(dependencies)

    expect(await interactiveAdmissions.tick()).toBe(1)

    expect(calls).toEqual([
      ['reject', 'refresh-1'],
      ['activate', 'refresh-2'],
    ])
  })

  test('runs the other planners when one throws, and logs and counts its failure', async () => {
    const { dependencies, calls } = createFakes({ failMonitoring: true })
    const telemetry = createTelemetry({ service: 'worker', plannerNames, drainIntervalMs: 0 })
    const errors: Array<{ event: string; fields: unknown }> = []

    telemetry.logger.error = (event, _error, fields) => {
      errors.push({ event, fields })
    }

    // 19 discovery + 7 name verification + 11 freshness + 13 coverage + 8 schedules
    // + 17 pruned, without primary monitoring
    expect(await runPlanners(createPlanners(dependencies), telemetry)).toBe(19 + 7 + 11 + 13 + 8 + 23 + 29 + 17 + 31)
    expect(callNames(calls)).toContain('clan-weekly-snapshot-schedule')
    expect(errors).toEqual([{ event: 'worker.planner.failed', fields: { planner: 'primary-monitoring' } }])

    const failures = telemetry.metrics.snapshot().find(({ name }) => name === 'worker_planner_failures_total')

    expect(failures?.series).toEqual([{ labels: { planner: 'primary-monitoring' }, value: 1 }])
  })

  test('counts a failure of every planner under its own name', async () => {
    const telemetry = createRuntimeTelemetry('operations-worker')

    const failingPlanners = createPlanners(createFakes().dependencies).map(({ name }) => ({
      name,
      tick: () => Promise.reject(new Error('planner unavailable')),
    }))

    telemetry.logger.error = () => {}

    await runPlanners(failingPlanners, telemetry)

    const failures = telemetry.metrics.snapshot().find(({ name }) => name === 'worker_planner_failures_total')

    expect(failures?.series).toEqual(failingPlanners.map(({ name }) => ({ labels: { planner: name }, value: 1 })))
    await telemetry.shutdown(10)
  })

  describe('schedules', () => {
    function schedulesPlanner(fakes: ReturnType<typeof createFakes>) {
      const planner = createPlanners(fakes.dependencies).find(({ name }) => name === 'leaderboard-schedules')

      if (!planner) {
        throw new Error('leaderboard-schedules planner is missing')
      }

      return planner
    }

    test('reconcile once per process', async () => {
      const fakes = createFakes()
      const planner = schedulesPlanner(fakes)

      expect(await planner.tick()).toBe(8)

      const callsAfterFirstTick = fakes.calls.length

      expect(await planner.tick()).toBe(0)
      expect(fakes.calls).toHaveLength(callsAfterFirstTick)

      expect(fakes.logs.map(({ event }) => event)).toEqual([
        'ranking.retention.scheduled',
        'leaderboard.deep_crawl.scheduled',
        'clan.weekly_snapshot.scheduled',
        'clan.leaderboard.scheduled',
        'statistics.season_picks.scheduled',
      ])
    })

    test('a new set of planners reconciles again', async () => {
      const fakes = createFakes()

      await schedulesPlanner(fakes).tick()

      expect(await schedulesPlanner(fakes).tick()).toBe(8)
    })

    test('try again on the next tick when reconciling failed part way', async () => {
      const fakes = createFakes({ failFirstSchedule: true })
      const planner = schedulesPlanner(fakes)

      await expect(planner.tick()).rejects.toThrow('schedule store unavailable')
      expect(await planner.tick()).toBe(8)
      expect(fakes.logs).toHaveLength(5)
    })

    test('count only schedules that changed', async () => {
      const fakes = createFakes({ scheduleOutcome: 'already-exists' })

      expect(await schedulesPlanner(fakes).tick()).toBe(0)
    })

    test('disable retention and deep crawl when switched off, and log how they were left', async () => {
      const fakes = createFakes({
        retentionEnabled: false,
        deepCrawlEnabled: false,
        scheduleOutcome: 'already-disabled',
      })

      // leaderboard schedules count anything but 'already-exists', the others also skip 'already-disabled'
      expect(await schedulesPlanner(fakes).tick()).toBe(2)

      expect(callNames(fakes.calls)).toEqual([
        'leaderboard-schedule',
        'leaderboard-schedule',
        'disable-retention',
        'disable-deep-crawl',
        'clan-weekly-snapshot-schedule',
        'clan-leaderboard-schedule',
        'clan-leaderboard-refresh-schedule',
        'season-picks-schedule',
      ])

      expect(fakes.calls.slice(2, 4)).toEqual([
        ['disable-retention', 'rankings:retention:v1'],
        ['disable-deep-crawl', 'rankings:1v1:deep:EU'],
      ])

      expect(fakes.logs).toEqual([
        {
          event: 'ranking.retention.scheduled',
          fields: { enabled: false, outcome: 'already-disabled', retentionHours: 48, maxGenerations: 6 },
        },
        { event: 'leaderboard.deep_crawl.scheduled', fields: { enabled: false, intervalMs: 3_600_000 } },
        {
          event: 'clan.weekly_snapshot.scheduled',
          fields: { outcome: 'already-disabled', firstDueAt: '2026-12-30T10:30:00.000Z' },
        },
        {
          event: 'clan.leaderboard.scheduled',
          fields: { outcome: 'already-disabled', refreshOutcome: 'already-disabled' },
        },
        { event: 'statistics.season_picks.scheduled', fields: { outcome: 'already-disabled' } },
      ])
    })
  })
})

import type { CreateClanLeaderboardSchedule, CreateClanWeeklySnapshotSchedule } from '@brawltome/clan'
import type { PrimaryMonitoringSnapshot } from '@brawltome/player'
import type { PostgresRefreshOperations, ReconcileResourceSchedulesResult } from '@brawltome/queue'
import type {
  CreateLeaderboardDeepCrawlSchedule,
  CreateLeaderboardSchedule,
  CreateRankingRetentionSchedule,
} from '@brawltome/ranking'
import type { ActorAdmission } from '@brawltome/request-admission'
import type { CreateSeasonPicksSchedule } from '@brawltome/statistics'
import type { Telemetry } from '@brawltome/telemetry'
import { reconcileInteractiveAdmissions } from './interactive-admissions'
import type { PlannerName } from './planner-names'

// one concern of the reconcile step: tick() does its planning and returns how many things it changed
export type Planner = { name: PlannerName; tick(): Promise<number> }

type ScheduleResult = { outcome: string }

export type ScheduleStore = {
  leaderboard(schedule: CreateLeaderboardSchedule): Promise<ScheduleResult>
  retention(schedule: CreateRankingRetentionSchedule): Promise<ScheduleResult>
  disableRetention(scheduleKey: string): Promise<ScheduleResult>
  deepCrawl(schedule: CreateLeaderboardDeepCrawlSchedule): Promise<ScheduleResult>
  disableDeepCrawl(scheduleKey: string): Promise<ScheduleResult>
  clanWeeklySnapshot(schedule: CreateClanWeeklySnapshotSchedule): Promise<ScheduleResult>
  clanLeaderboard(schedule: CreateClanLeaderboardSchedule): Promise<ScheduleResult>
  clanLeaderboardRefresh(schedule: CreateClanLeaderboardSchedule): Promise<ScheduleResult>
  seasonPicks(schedule: CreateSeasonPicksSchedule): Promise<ScheduleResult>
}

export type PlannerDependencies = {
  operations: Pick<
    PostgresRefreshOperations,
    'listAwaitingInteractiveRefreshes' | 'activateAdmittedInteractiveRefresh' | 'rejectExpiredInteractiveRefresh'
  >
  actorAdmission: Pick<ActorAdmission, 'hasActorReservation'>
  primaryMonitoring: {
    readSnapshot(): Promise<PrimaryMonitoringSnapshot>
    reconcile(
      snapshot: PrimaryMonitoringSnapshot,
    ): Promise<Pick<ReconcileResourceSchedulesResult, 'created' | 'retired'>>
  }
  discovery: Pick<Planner, 'tick'>
  nameVerification: Pick<Planner, 'tick'>
  freshness: Pick<Planner, 'tick'>
  rankedCoverage: Pick<Planner, 'tick'>
  hourlyGames: Pick<Planner, 'tick'>
  ladderDays: Pick<Planner, 'tick'>
  operationRetention: Pick<Planner, 'tick'>
  refreshEffects: Pick<Planner, 'tick'>
  schedules: {
    store: ScheduleStore
    leaderboard: readonly CreateLeaderboardSchedule[]
    rankingRetention: {
      config: { enabled: boolean; retentionHours: number; maxGenerations: number }
      definition: CreateRankingRetentionSchedule
    }
    deepCrawl: {
      config: { enabled: boolean; intervalMs: number }
      definitions: readonly CreateLeaderboardDeepCrawlSchedule[]
    }
    clanWeeklySnapshot: CreateClanWeeklySnapshotSchedule
    clanLeaderboard: CreateClanLeaderboardSchedule
    clanLeaderboardRefresh: CreateClanLeaderboardSchedule
    seasonPicks: CreateSeasonPicksSchedule
  }
  telemetry: { logger: { info(event: string, fields: Record<string, unknown>): void } }
}

function createInteractiveAdmissionsPlanner({ operations, actorAdmission }: PlannerDependencies): Planner {
  return {
    name: 'interactive-admissions',
    tick: () => reconcileInteractiveAdmissions(operations, actorAdmission),
  }
}

function createPrimaryMonitoringPlanner({ primaryMonitoring }: PlannerDependencies): Planner {
  return {
    name: 'primary-monitoring',
    async tick() {
      const snapshot = await primaryMonitoring.readSnapshot()
      const { created, retired } = await primaryMonitoring.reconcile(snapshot)

      return created + retired
    },
  }
}

function isScheduleChanged(result: ScheduleResult): boolean {
  return result.outcome !== 'already-exists' && result.outcome !== 'already-disabled'
}

async function reconcileLeaderboardSchedules({ schedules }: PlannerDependencies): Promise<number> {
  let changed = 0

  for (const definition of schedules.leaderboard) {
    const schedule = await schedules.store.leaderboard(definition)

    if (schedule.outcome !== 'already-exists') {
      changed++
    }
  }

  return changed
}

async function reconcileRetentionSchedule({ schedules, telemetry }: PlannerDependencies): Promise<number> {
  const { config, definition } = schedules.rankingRetention

  const retention = config.enabled
    ? await schedules.store.retention(definition)
    : await schedules.store.disableRetention(definition.scheduleKey)

  telemetry.logger.info('ranking.retention.scheduled', {
    enabled: config.enabled,
    outcome: retention.outcome,
    retentionHours: config.retentionHours,
    maxGenerations: config.maxGenerations,
  })

  return isScheduleChanged(retention) ? 1 : 0
}

async function reconcileDeepCrawlSchedules({ schedules, telemetry }: PlannerDependencies): Promise<number> {
  const { config, definitions } = schedules.deepCrawl
  let changed = 0

  for (const definition of definitions) {
    const crawl = config.enabled
      ? await schedules.store.deepCrawl(definition)
      : await schedules.store.disableDeepCrawl(definition.scheduleKey)

    if (isScheduleChanged(crawl)) {
      changed++
    }
  }

  telemetry.logger.info('leaderboard.deep_crawl.scheduled', { enabled: config.enabled, intervalMs: config.intervalMs })

  return changed
}

async function reconcileClanWeeklySnapshotSchedule({ schedules, telemetry }: PlannerDependencies): Promise<number> {
  const definition = schedules.clanWeeklySnapshot
  const snapshot = await schedules.store.clanWeeklySnapshot(definition)

  telemetry.logger.info('clan.weekly_snapshot.scheduled', {
    outcome: snapshot.outcome,
    firstDueAt: definition.firstDueAt,
  })

  return isScheduleChanged(snapshot) ? 1 : 0
}

async function reconcileClanLeaderboardSchedules({ schedules, telemetry }: PlannerDependencies): Promise<number> {
  const board = await schedules.store.clanLeaderboard(schedules.clanLeaderboard)
  const refresh = await schedules.store.clanLeaderboardRefresh(schedules.clanLeaderboardRefresh)

  telemetry.logger.info('clan.leaderboard.scheduled', { outcome: board.outcome, refreshOutcome: refresh.outcome })

  return [board, refresh].filter(isScheduleChanged).length
}

async function reconcileSeasonPicksSchedule({ schedules, telemetry }: PlannerDependencies): Promise<number> {
  const { outcome } = await schedules.store.seasonPicks(schedules.seasonPicks)

  telemetry.logger.info('statistics.season_picks.scheduled', { outcome })

  return isScheduleChanged({ outcome }) ? 1 : 0
}

// schedules only change with configuration, so once per process is enough; a failed pass is retried on the next tick
function createScheduleReconciliationPlanner(dependencies: PlannerDependencies): Planner {
  let isReconciled = false

  return {
    name: 'leaderboard-schedules',
    async tick() {
      if (isReconciled) {
        return 0
      }

      const leaderboard = await reconcileLeaderboardSchedules(dependencies)
      const retention = await reconcileRetentionSchedule(dependencies)
      const deepCrawl = await reconcileDeepCrawlSchedules(dependencies)
      const clanWeeklySnapshot = await reconcileClanWeeklySnapshotSchedule(dependencies)
      const clanLeaderboard = await reconcileClanLeaderboardSchedules(dependencies)
      const seasonPicks = await reconcileSeasonPicksSchedule(dependencies)

      isReconciled = true

      return leaderboard + retention + deepCrawl + clanWeeklySnapshot + clanLeaderboard + seasonPicks
    },
  }
}

export function createPlanners(dependencies: PlannerDependencies): readonly Planner[] {
  return [
    createInteractiveAdmissionsPlanner(dependencies),
    createPrimaryMonitoringPlanner(dependencies),
    { name: 'discovery', tick: () => dependencies.discovery.tick() },
    { name: 'player-name-verification', tick: () => dependencies.nameVerification.tick() },
    { name: 'freshness', tick: () => dependencies.freshness.tick() },
    // after freshness: a recently viewed player takes the shared background slot before a coverage refresh does
    { name: 'ranked-coverage', tick: () => dependencies.rankedCoverage.tick() },
    createScheduleReconciliationPlanner(dependencies),
    { name: 'hourly-games', tick: () => dependencies.hourlyGames.tick() },
    { name: 'ladder-days', tick: () => dependencies.ladderDays.tick() },
    { name: 'operation-retention', tick: () => dependencies.operationRetention.tick() },
    { name: 'refresh-effects', tick: () => dependencies.refreshEffects.tick() },
  ]
}

type PlannerTelemetry = Pick<Telemetry, 'logger' | 'metrics'>

// a planner that throws skips only its own tick, so one failing concern can't stop the others or the schedules
async function tickIsolated(planner: Planner, telemetry: PlannerTelemetry): Promise<number> {
  try {
    return await planner.tick()
  } catch (error) {
    telemetry.metrics.add('worker_planner_failures_total', 1, { planner: planner.name })
    telemetry.logger.error('worker.planner.failed', error, { planner: planner.name })

    return 0
  }
}

// one after another, in list order
export async function runPlanners(planners: readonly Planner[], telemetry: PlannerTelemetry): Promise<number> {
  let changed = 0

  for (const planner of planners) {
    changed += await tickIsolated(planner, telemetry)
  }

  return changed
}

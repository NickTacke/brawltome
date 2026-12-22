import type { CreateClanLeaderboardSchedule, CreateClanWeeklySnapshotSchedule } from '@brawltome/clan'
import {
  clanLeaderboardIntervalMs,
  clanLeaderboardRefreshIntervalMs,
  clanWeeklySnapshotIntervalMs,
} from '@brawltome/clan'
import { parseBoundedInteger, parsePositiveInteger } from '@brawltome/foundation'
import type { AdmissionConfig, BackgroundWorkClass, WorkClass } from '@brawltome/queue'
import { validateAdmissionConfig } from '@brawltome/queue'
import type {
  CreateLeaderboardDeepCrawlSchedule,
  CreateRankingRetentionSchedule,
  LeaderboardConfig,
  LeaderboardDeepCrawlConfig,
  LeaderboardDeepCrawlMode,
  RankingRetentionConfig,
} from '@brawltome/ranking'
import { leaderboardDeepCrawlRegions } from '@brawltome/ranking'
import type { CreateSeasonPicksSchedule } from '@brawltome/statistics'
import { seasonPicksIntervalMs } from '@brawltome/statistics'

export function readBrawlhallaV1RequestLimit(value: string | undefined): number {
  return parseBoundedInteger(value, {
    name: 'BRAWLHALLA_V1_REQUEST_LIMIT',
    fallback: 1_800,
    minimum: 1,
    maximum: 1_800,
  })
}

// brawltools publishes no limit, so one call a second is the starting point and the ceiling
export function readBrawltoolsRequestLimit(value: string | undefined): number {
  return parseBoundedInteger(value, {
    name: 'BRAWLTOOLS_REQUEST_LIMIT',
    fallback: 60,
    minimum: 1,
    maximum: 60,
  })
}

export function readSourceBackgroundHeadroom(value: string | undefined, minimumSourceLimit: number): number {
  return parseBoundedInteger(value, {
    name: 'SOURCE_BACKGROUND_HEADROOM',
    fallback: 30,
    minimum: 0,
    maximum: minimumSourceLimit - 1,
  })
}

// the deploy connection budget (database-pools.ts, CONTRIBUTING.md) is computed for this many job slots
export const maxOperationsTotalConcurrency = 23

// the worker's discovery pool is sized for this many projection operations at once (see database-pools.ts)
export const maxProjectionConcurrency = 2

export type WorkerDatabaseSessionConfig = {
  connectTimeoutSeconds: number
  statementTimeoutMs: number
  idleInTransactionSessionTimeoutMs: number
}

// every postgres.js client the worker creates inherits these session timeouts; parameters already in the URL win, so
// operators can still override them
export function workerDatabaseUrl(connectionString: string, config: WorkerDatabaseSessionConfig): string {
  const url = new URL(connectionString)

  const defaults: Record<string, number> = {
    connect_timeout: config.connectTimeoutSeconds,
    statement_timeout: config.statementTimeoutMs,
    idle_in_transaction_session_timeout: config.idleInTransactionSessionTimeoutMs,
  }

  for (const [name, value] of Object.entries(defaults)) {
    if (!url.searchParams.has(name)) {
      url.searchParams.set(name, String(value))
    }
  }

  return url.toString()
}

const defaultClassSettingMaximum = 10_000

function readClassConcurrency(env: NodeJS.ProcessEnv): Record<WorkClass, number> {
  const read = (name: string, fallback: number, maximum = defaultClassSettingMaximum) =>
    parsePositiveInteger(env[name], { name, fallback, maximum })

  return {
    interactive: read('OPERATIONS_INTERACTIVE_CONCURRENCY', 4),
    'primary-monitoring': read('OPERATIONS_PRIMARY_MONITORING_CONCURRENCY', 2),
    leaderboard: read('OPERATIONS_LEADERBOARD_CONCURRENCY', 1),
    'global-statistics': read('OPERATIONS_GLOBAL_STATISTICS_CONCURRENCY', 1),
    projection: read('OPERATIONS_PROJECTION_CONCURRENCY', 2, maxProjectionConcurrency),
    maintenance: read('OPERATIONS_MAINTENANCE_CONCURRENCY', 1),
  }
}

function readBackgroundWeights(env: NodeJS.ProcessEnv): Record<BackgroundWorkClass, number> {
  const read = (name: string, fallback: number) =>
    parsePositiveInteger(env[name], { name, fallback, maximum: defaultClassSettingMaximum })

  return {
    'primary-monitoring': read('OPERATIONS_PRIMARY_MONITORING_WEIGHT', 8),
    leaderboard: read('OPERATIONS_LEADERBOARD_WEIGHT', 4),
    'global-statistics': read('OPERATIONS_GLOBAL_STATISTICS_WEIGHT', 2),
    projection: read('OPERATIONS_PROJECTION_WEIGHT', 4),
    maintenance: read('OPERATIONS_MAINTENANCE_WEIGHT', 1),
  }
}

const leaderboardModes = [
  { mode: '1v1', kind: 'leaderboard-1v1' },
  { mode: '2v2', kind: 'leaderboard-2v2' },
  { mode: 'solo2v2', kind: 'leaderboard-solo-2v2' },
  { mode: '3v3', kind: 'leaderboard-3v3' },
] as const

export function leaderboardScheduleDefinitions(config: LeaderboardConfig) {
  const baseDueAt = new Date(config.firstDueAt).getTime()

  if (!Number.isFinite(baseDueAt)) {
    throw new Error('leaderboard firstDueAt must be a valid timestamp')
  }

  const staggerMs = Math.floor(config.intervalMs / leaderboardModes.length)

  return leaderboardModes.map((definition, index) => ({
    ...definition,
    scheduleKey: `rankings:${definition.mode}:v1`,
    operationKeyPrefix: `rankings:${definition.mode}`,
    workClass: 'leaderboard' as const,
    intervalMs: config.intervalMs,
    firstDueAt: new Date(baseDueAt + index * staggerMs).toISOString(),
    payload: { pageDepth: config.pageDepth, intervalMs: config.intervalMs },
    provenance: { source: 'rankings-schedule', requestedBy: 'issue-202' },
  }))
}

// one maintenance run every 15 minutes, offset from the leaderboard windows, expires at most one bounded batch
export function rankingRetentionScheduleDefinition(config: RankingRetentionConfig): CreateRankingRetentionSchedule {
  return {
    scheduleKey: 'rankings:retention:v1',
    operationKeyPrefix: 'rankings:retention',
    workClass: 'maintenance',
    intervalMs: config.intervalMs,
    firstDueAt: config.firstDueAt,
    payload: { retentionHours: config.retentionHours, maxGenerations: config.maxGenerations },
    provenance: { source: 'ranking-retention-schedule', requestedBy: 'ranking-retention' },
  }
}

// half an hour after 10:00 UTC on Thursday. the in-game week turns over on Thursday with the daily reset, 5am Eastern:
// 09:00 UTC in summer and 10:00 UTC in winter. a fixed UTC time can't follow daylight saving, so it sits after the
// later of the two. the first run is a week after the release that adds it, so the old worker, which doesn't know the
// kind, is gone by then. a failing guild or a V1 outage spends no attempt, so the 20 are for database errors and
// for deploys that cut a slice off
export function clanWeeklySnapshotScheduleDefinition(): CreateClanWeeklySnapshotSchedule {
  return {
    scheduleKey: 'clans:weekly-snapshot:v1',
    operationKeyPrefix: 'clans:weekly-snapshot',
    workClass: 'maintenance',
    intervalMs: clanWeeklySnapshotIntervalMs,
    firstDueAt: '2026-11-19T10:30:00.000Z',
    payload: {},
    provenance: { source: 'clan-weekly-snapshot-schedule', requestedBy: 'guild-last-week' },
    maxAttempts: 20,
  }
}

// both clan leaderboard jobs start hours after the release that adds them, so the old worker, which doesn't know the
// kinds, is gone by then. the refresh starts later still, once there is a board to work through
export function clanLeaderboardScheduleDefinition(): CreateClanLeaderboardSchedule {
  return {
    scheduleKey: 'clans:leaderboard:v1',
    operationKeyPrefix: 'clans:leaderboard',
    workClass: 'maintenance',
    intervalMs: clanLeaderboardIntervalMs,
    firstDueAt: '2026-12-22T21:00:00.000Z',
    payload: {},
    provenance: { source: 'clan-leaderboard-schedule', requestedBy: 'guild-rankings' },
  }
}

export function clanLeaderboardRefreshScheduleDefinition(): CreateClanLeaderboardSchedule {
  return {
    scheduleKey: 'clans:leaderboard-refresh:v1',
    operationKeyPrefix: 'clans:leaderboard-refresh',
    workClass: 'maintenance',
    intervalMs: clanLeaderboardRefreshIntervalMs,
    firstDueAt: '2026-12-22T21:10:00.000Z',
    payload: {},
    provenance: { source: 'clan-leaderboard-refresh-schedule', requestedBy: 'guild-rankings' },
  }
}

// the first run is hours after the release that adds it, so the old worker, which doesn't know the kind, is gone by then
export function seasonPicksScheduleDefinition(): CreateSeasonPicksSchedule {
  return {
    scheduleKey: 'statistics:season-picks:v1',
    operationKeyPrefix: 'statistics:season-picks',
    workClass: 'global-statistics',
    intervalMs: seasonPicksIntervalMs,
    firstDueAt: '2026-12-22T12:00:00.000Z',
    payload: {},
    provenance: { source: 'season-picks-schedule', requestedBy: 'season-legends' },
  }
}

// one crawl per region per interval, spread evenly so the regions never compete for V1 admission at once
export function leaderboardDeepCrawlScheduleDefinitions(
  config: LeaderboardDeepCrawlConfig,
): CreateLeaderboardDeepCrawlSchedule[] {
  const baseDueAt = new Date(config.firstDueAt).getTime()

  const definitions = (
    mode: LeaderboardDeepCrawlMode,
    intervalMs: number,
    offsetMs: number,
  ): CreateLeaderboardDeepCrawlSchedule[] => {
    const staggerMs = Math.floor(intervalMs / leaderboardDeepCrawlRegions.length)

    return leaderboardDeepCrawlRegions.map((region, index) => ({
      scheduleKey: `rankings:${mode}:deep:${region}`,
      operationKeyPrefix: `rankings:${mode}:deep:${region}`,
      workClass: 'leaderboard' as const,
      intervalMs,
      firstDueAt: new Date(baseDueAt + offsetMs + index * staggerMs).toISOString(),
      // the original 1v1 schedules carry no mode; keeping their payload keeps their definition unchanged
      payload: mode === '1v1' ? { region, intervalMs } : { mode, region, intervalMs },
      provenance: { source: 'leaderboard-deep-crawl-schedule', requestedBy: 'proactive-freshness' },
    }))
  }

  // solo 2v2 regions start halfway between the 1v1 ones; each mode then keeps its own cadence
  return [
    ...definitions('1v1', config.intervalMs, 0),
    ...definitions(
      'solo2v2',
      config.soloIntervalMs,
      Math.floor(config.intervalMs / leaderboardDeepCrawlRegions.length / 2),
    ),
    ...definitions('2v2', config.teamsIntervalMs, 15 * 60 * 1000),
  ]
}

export function readOperationsWorkerConfig(env: NodeJS.ProcessEnv) {
  const admission: AdmissionConfig = {
    totalConcurrency: parsePositiveInteger(env.OPERATIONS_TOTAL_CONCURRENCY, {
      name: 'OPERATIONS_TOTAL_CONCURRENCY',
      fallback: 8,
      maximum: maxOperationsTotalConcurrency,
    }),
    interactiveReservation: parsePositiveInteger(env.OPERATIONS_INTERACTIVE_RESERVATION, {
      name: 'OPERATIONS_INTERACTIVE_RESERVATION',
      fallback: 2,
      maximum: 10_000,
    }),
    classConcurrency: readClassConcurrency(env),
    backgroundWeights: readBackgroundWeights(env),
  }

  // retryable failures back off exponentially (2s, 6s, then capped at 15s by default) with +/-20% jitter so a brief
  // upstream hiccup is ridden out across four interactive attempts while the whole retry window stays inside the ~30s
  // the profile page waits for a refresh. rate-limited work keeps its Retry-After delay
  const retryDelayMs = parsePositiveInteger(env.OPERATIONS_RETRY_DELAY_MS, {
    name: 'OPERATIONS_RETRY_DELAY_MS',
    fallback: 2_000,
    maximum: 300_000,
  })

  const retryBackoff = {
    multiplier: parseBoundedInteger(env.OPERATIONS_RETRY_BACKOFF_MULTIPLIER, {
      name: 'OPERATIONS_RETRY_BACKOFF_MULTIPLIER',
      fallback: 3,
      minimum: 1,
      maximum: 10,
    }),
    maxDelayMs: parseBoundedInteger(env.OPERATIONS_RETRY_MAX_DELAY_MS, {
      name: 'OPERATIONS_RETRY_MAX_DELAY_MS',
      fallback: Math.max(15_000, retryDelayMs),
      minimum: retryDelayMs,
      maximum: 900_000,
    }),
    jitterRatio: 0.2,
  }

  return {
    leaseMs: parsePositiveInteger(env.OPERATIONS_LEASE_MS, {
      name: 'OPERATIONS_LEASE_MS',
      fallback: 30_000,
      maximum: 300_000,
    }),
    pollMs: parsePositiveInteger(env.OPERATIONS_POLL_MS, {
      name: 'OPERATIONS_POLL_MS',
      fallback: 1_000,
      maximum: 60_000,
    }),
    retryDelayMs,
    retryBackoff,
    sourceUnavailableRetryMs: parseBoundedInteger(env.SOURCE_UNAVAILABLE_RETRY_MS, {
      name: 'SOURCE_UNAVAILABLE_RETRY_MS',
      fallback: 60_000,
      minimum: 1_000,
      maximum: 900_000,
    }),
    scheduleBatchSize: parsePositiveInteger(env.OPERATIONS_SCHEDULE_BATCH_SIZE, {
      name: 'OPERATIONS_SCHEDULE_BATCH_SIZE',
      fallback: 100,
      maximum: 1_000,
    }),
    // exit (and let Docker restart the worker) when no loop has iterated for 10 minutes: every call is hung
    stallTimeoutMs: parseBoundedInteger(env.OPERATIONS_STALL_TIMEOUT_MS, {
      name: 'OPERATIONS_STALL_TIMEOUT_MS',
      fallback: 10 * 60 * 1000,
      minimum: 60_000,
      maximum: 60 * 60 * 1000,
    }),
    // worker statements are batched (discovery reconciliation streams ~188s as many short statements), so a 5-minute
    // per-statement and idle-in-transaction ceiling only ends sessions that are really stuck
    database: {
      connectTimeoutSeconds: parseBoundedInteger(env.OPERATIONS_DATABASE_CONNECT_TIMEOUT_SECONDS, {
        name: 'OPERATIONS_DATABASE_CONNECT_TIMEOUT_SECONDS',
        fallback: 10,
        minimum: 1,
        maximum: 120,
      }),
      statementTimeoutMs: parseBoundedInteger(env.OPERATIONS_DATABASE_STATEMENT_TIMEOUT_MS, {
        name: 'OPERATIONS_DATABASE_STATEMENT_TIMEOUT_MS',
        fallback: 5 * 60 * 1000,
        minimum: 1_000,
        maximum: 60 * 60 * 1000,
      }),
      idleInTransactionSessionTimeoutMs: parseBoundedInteger(env.OPERATIONS_DATABASE_IDLE_IN_TRANSACTION_TIMEOUT_MS, {
        name: 'OPERATIONS_DATABASE_IDLE_IN_TRANSACTION_TIMEOUT_MS',
        fallback: 5 * 60 * 1000,
        minimum: 1_000,
        maximum: 60 * 60 * 1000,
      }),
    } satisfies WorkerDatabaseSessionConfig,
    // full-snapshot reconciliation reads every player in long single statements; the worker-wide 5 min limit
    // cancelled it (SQLSTATE 57014) and turned it into a retry loop, so discovery sessions get their own ceiling
    discoveryStatementTimeoutMs: parseBoundedInteger(env.OPERATIONS_DISCOVERY_STATEMENT_TIMEOUT_MS, {
      name: 'OPERATIONS_DISCOVERY_STATEMENT_TIMEOUT_MS',
      fallback: 30 * 60 * 1000,
      minimum: 60_000,
      maximum: 2 * 60 * 60 * 1000,
    }),
    admission: validateAdmissionConfig(admission),
  }
}

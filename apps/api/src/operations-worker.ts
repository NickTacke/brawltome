import { hostname } from 'node:os'
import { createPostgresAccounts, proofEffectStore } from '@brawltome/accounts'
import type { BhApiClientOptions, RequestQueue } from '@brawltome/bhapi'
import {
  BhApiClient,
  brawlhallaV0RequestLimit,
  brawlhallaV0WindowMs,
  createBhApiRequestQueue,
  createBhApiV1RequestQueue,
} from '@brawltome/bhapi'
import {
  createPostgresClanDiscoverySource,
  createPostgresClans,
  createPostgresWeeklySnapshots,
  defaultClanWeeklySnapshotSliceGuilds,
  reconcileClanWeeklySnapshotSchedule,
} from '@brawltome/clan'
import {
  createDiscoveryReconciliationBackoff,
  createPostgresDiscovery,
  readDiscoveryConfig,
} from '@brawltome/discovery'
import { checkModuleList } from '@brawltome/foundation'
import { createLegendReferenceIndex, legendSlug, legends, normalizeWeaponName } from '@brawltome/game-data'
import type { CareerLegendReference } from '@brawltome/player'
import {
  createFreshnessPlanner,
  createPlayerNameVerificationExecutor,
  createPlayerNameVerificationPlanner,
  createPostgresCareerPlayers,
  createPostgresLeaderboardPlayerNames,
  createPostgresLeaderboardRanked,
  createPostgresPlayerDiscoverySource,
  createPostgresPlayerFreshness,
  createPostgresPlayerNameVerifications,
  createPostgresProfileViews,
  createPostgresRankedCoverage,
  createPostgresRankedPlayers,
  createRankedCoveragePlanner,
  createRankedCoverageRefreshes,
  createRecentlyViewedRefreshes,
  createSteamPlayerEvidenceResolver,
  readPlayerConfig,
  reconcilePrimaryMonitoring,
} from '@brawltome/player'
import type { Lease } from '@brawltome/queue'
import {
  createJobRegistry,
  createPostgresRefreshOperations,
  runOneJob,
  SourceAdmissionLimitedError,
  succeededRetention,
  waitForRenewal,
} from '@brawltome/queue'
import {
  createLeaderboardDeepCrawlProgress,
  createPostgresRanking,
  defaultDeepCrawlSlicePages,
  disableLeaderboardDeepCrawlSchedule,
  disableRankingRetentionSchedule,
  fetchLeaderboardPage,
  readAppliedLeaderboardEffects,
  readRankingConfig,
  reconcileLeaderboardDeepCrawlSchedule,
  reconcileLeaderboardSchedule,
  reconcileRankingRetentionSchedule,
} from '@brawltome/ranking'
import { createPostgresRequestAdmission } from '@brawltome/request-admission'
import {
  createPostgresStatistics,
  createStatisticsReservations,
  reconcileStatisticsCohort,
} from '@brawltome/statistics'
import { instrumentHttpHandler, renderPrometheus } from '@brawltome/telemetry'
import { serve } from 'bun'
import { Hono } from 'hono'
import { internalSecretValid } from './auth/internal-secret'
import { createWorkerDatabases } from './database-pools'
import { createHealthRoutes } from './health-routes'
import { checkAdmissionReservingContracts, checkJobKinds, jobContracts } from './job-contracts'
import {
  clanWeeklySnapshotScheduleDefinition,
  leaderboardDeepCrawlScheduleDefinitions,
  leaderboardScheduleDefinitions,
  rankingRetentionScheduleDefinition,
  readBrawlhallaV1RequestLimit,
  readBrawltoolsRequestLimit,
  readOperationsWorkerConfig,
  readSourceBackgroundHeadroom,
} from './operations-worker-config'
import { runOperationsWorker } from './operations-worker-runtime'
import { createPostgresReadiness } from './postgres-readiness'
import { readAuthenticatedRefreshIpLimit, readPort, readRuntimeConfig } from './runtime-config'
import { createRuntimeLifecycle } from './runtime-lifecycle'
import { createStatisticsCollection } from './statistics-collection-source'
import { createRuntimeTelemetry } from './telemetry'
import { createWorkerJobs } from './worker/job-list'
import { createOperationRetentionPlanner, readOperationRetentionRowsPerMinute } from './worker/operation-retention'
import { createPlanners, runPlanners } from './worker/planners'
import { workerModules } from './worker-modules'

const configuredConnectionString = process.env.DATABASE_URL

if (!configuredConnectionString) {
  throw new Error('DATABASE_URL is required')
}

const configuredApiKey = process.env.BRAWLHALLA_API_KEY

if (!configuredApiKey) {
  throw new Error('BRAWLHALLA_API_KEY is required')
}

const apiKey: string = configuredApiKey

const legendReferences = createLegendReferenceIndex(
  legends
    .filter(({ displayName, weaponOne, weaponTwo }) => displayName && weaponOne && weaponTwo)
    .map((legend) => ({
      legendId: legend.heroId,
      legendNameKey: legendSlug(legend.heroId, legend.displayName),
      bioName: legend.displayName,
      weaponOne: legend.weaponOne,
      weaponTwo: legend.weaponTwo,
    })),
)

function resolveLegendReference(legendId: number, legendNameKey: string): CareerLegendReference | null {
  const byId = legendReferences.getById(legendId)
  const byKey = legendReferences.getByKey(legendNameKey)

  if (!byId || !byKey || byId.legendId !== byKey.legendId || byId.legendNameKey !== byKey.legendNameKey) {
    return null
  }

  return {
    legendId: byId.legendId,
    legendNameKey: byId.legendNameKey,
    weaponOne: normalizeWeaponName(byId.weaponOne),
    weaponTwo: normalizeWeaponName(byId.weaponTwo),
  }
}

checkModuleList(workerModules)

const telemetry = createRuntimeTelemetry('operations-worker')
const workerConfig = readOperationsWorkerConfig(process.env)
const rankingConfig = readRankingConfig(process.env)
const discoveryConfig = readDiscoveryConfig(process.env)
const playerConfig = readPlayerConfig(process.env, { sourceWindowMs: brawlhallaV0WindowMs })
// three clients by role (main, lease renewals, discovery), sized in database-pools.ts to fit the connection budget
const databases = createWorkerDatabases(configuredConnectionString, workerConfig)
const brawlhallaV1RequestLimit = readBrawlhallaV1RequestLimit(process.env.BRAWLHALLA_V1_REQUEST_LIMIT)
const brawltoolsRequestLimit = readBrawltoolsRequestLimit(process.env.BRAWLTOOLS_REQUEST_LIMIT)

const sourceBackgroundHeadroom = readSourceBackgroundHeadroom(
  process.env.SOURCE_BACKGROUND_HEADROOM,
  Math.min(brawlhallaV0RequestLimit, brawlhallaV1RequestLimit),
)

const accounts = createPostgresAccounts(databases.main)
// projection and reconciliation work runs on the discovery client; the quick checks the scheduler and claims make
// use the main one, so they never queue behind a reconciliation that holds the discovery connections for minutes
const discovery = createPostgresDiscovery(databases.discovery)
const discoveryChecks = createPostgresDiscovery(databases.main)

const statistics = createPostgresStatistics(databases.main)
const statisticsReservations = createStatisticsReservations(databases.main)

const ranking = createPostgresRanking(databases.main)
const clans = createPostgresClans(databases.main)

const playerDiscoverySource = createPostgresPlayerDiscoverySource(databases.discovery)
const clanDiscoverySource = createPostgresClanDiscoverySource(databases.discovery)

const careerPlayers = createPostgresCareerPlayers(databases.main)
const playerNameVerifications = createPostgresPlayerNameVerifications(databases.main)

const rankedPlayers = createPostgresRankedPlayers(databases.main, {
  resolveCareerMainLegend: (brawlhallaId) => careerPlayers.mainLegendById(brawlhallaId),
})

const executePlayerNameVerification = createPlayerNameVerificationExecutor({
  config: playerConfig.nameVerification,
  readSourceUsage: readV0SourceUsage,
  verifications: playerNameVerifications,
  rankedPlayers,
  rankedSource: (admitSourceCall) => {
    const admittedBhapi = createWorkerBhApiClient(({ domain }) => admitSourceCall(domain))

    return { getRanked: (brawlhallaId, options) => admittedBhapi.getPlayerRanked(brawlhallaId, options) }
  },
  telemetry,
})

// the queue needs these jobs' effect checks to be built, so the jobs can only reach the queue once they run
const leaseActive = (lease: Lease<unknown>): Promise<boolean> => operations.leaseActive(lease)

const leaderboardPlayerNames = createPostgresLeaderboardPlayerNames(databases.main)
const leaderboardRanked = createPostgresLeaderboardRanked(databases.main)

const workerJobs = createWorkerJobs({
  ranking: {
    retention: { store: ranking, isEnabled: rankingConfig.retention.enabled, telemetry },
    leaderboards: {
      publication: ranking,
      source: {
        fetchPage: (input) =>
          fetchLeaderboardPage(input, {
            onRateLimited: (retryAfterSeconds) => requestAdmission.pauseSource('brawlhalla-v1', retryAfterSeconds),
          }),
      },
      sourceAdmission: { admitSource: (input) => requestAdmission.admitSource(input) },
      waitForSourceAdmission: waitForRenewal,
      waitForSourceRetry: waitForRenewal,
      playerNames: leaderboardPlayerNames,
      rankedStandings: leaderboardRanked,
      teamModes: leaderboardRanked,
      progress: createLeaderboardDeepCrawlProgress(databases.main),
      slicePages: defaultDeepCrawlSlicePages,
      pageDelayMs: rankingConfig.deepCrawl.pageDelayMs,
      retryTimings: {
        retryDelayMs: workerConfig.retryDelayMs,
        sourceUnavailableRetryMs: workerConfig.sourceUnavailableRetryMs,
      },
      telemetry,
    },
  },
  discovery: {
    work: discovery,
    checks: discoveryChecks,
    playerSource: playerDiscoverySource,
    clanSource: clanDiscoverySource,
    leaseActive,
  },
  clan: {
    clans,
    createBrawlhallaClient: createWorkerBhApiClient,
    weeklySnapshot: {
      snapshots: createPostgresWeeklySnapshots(databases.main),
      sliceGuilds: defaultClanWeeklySnapshotSliceGuilds,
      // a V1 call takes about 0.33 s, so pausing as long as the deep crawl does between pages keeps a guild at about
      // 0.5 s: some 600 calls per 5 minutes, and about 40 minutes for production's 4,509 guilds
      guildDelayMs: rankingConfig.deepCrawl.pageDelayMs,
      waitBetweenGuilds: waitForRenewal,
      waitBeforeGuildRetry: waitForRenewal,
      retryTimings: {
        retryDelayMs: workerConfig.retryDelayMs,
        sourceUnavailableRetryMs: workerConfig.sourceUnavailableRetryMs,
      },
      now: () => new Date(),
      telemetry,
    },
  },
  accounts: {
    accounts: accounts.accounts,
    createEvidenceResolver: createPrimaryPlayerEvidenceResolver,
    primaryMonitoring: accounts.primaryMonitoring,
  },
  player: {
    rankedPlayers,
    careerPlayers,
    createBrawlhallaClient: createWorkerBhApiClient,
    resolveLegendReference,
    verifyName: executePlayerNameVerification,
  },
  statistics: {
    statistics,
    sourceAdmission: { admitSource: (input) => requestAdmission.admitSource(input) },
    ...createStatisticsCollection((queue) => createWorkerBhApiClient(undefined, queue)),
  },
  esports: { database: databases.main, telemetry },
})

checkJobKinds(workerJobs)
checkAdmissionReservingContracts(jobContracts)

const jobRegistry = createJobRegistry(workerJobs)

const operations = createPostgresRefreshOperations(
  { database: databases.main, renewals: databases.renewals },
  {
    contracts: jobContracts,
    jobs: workerJobs,
    onInvalidRow: ({ operationId, kind, reason }) =>
      telemetry.logger.error('operation.claim.invalid_row', new Error(reason), { operationId, kind }),
    proofEffects: proofEffectStore,
    readAppliedLeaderboardEffects,
  },
)

const requestAdmission = createPostgresRequestAdmission(databases.main, {
  authenticatedIpLimit: readAuthenticatedRefreshIpLimit(process.env.AUTHENTICATED_REFRESH_IP_LIMIT),
  sourceLimits: {
    'brawlhalla-v0': brawlhallaV0RequestLimit,
    'brawlhalla-v1': brawlhallaV1RequestLimit,
    brawltools: brawltoolsRequestLimit,
  },
  sourceWindowSeconds: { 'brawlhalla-v1': 5 * 60, brawltools: 60 },
  // brawltools has no on-demand callers, so its whole limit goes to the esports jobs
  sourceBackgroundHeadroom: { 'brawlhalla-v0': sourceBackgroundHeadroom, 'brawlhalla-v1': sourceBackgroundHeadroom },
  minimumSourceSpacingMs: 150,
})

const bhapiV0Queue = createBhApiRequestQueue()
const bhapiV1Queue = createBhApiV1RequestQueue(brawlhallaV1RequestLimit)

// not tools.createSourceAdmitter: verification spends background budget under a key of its own, whatever its work class
function createPrimaryPlayerEvidenceResolver(lease: Lease<unknown>) {
  const admittedBhapi = createWorkerBhApiClient(async ({ domain }) => {
    const admission = await requestAdmission.admitSource({
      domain,
      reservationKey: `${lease.operationId}:primary-player:${lease.attemptNumber}`,
      units: 1,
      caller: 'background',
    })

    if (admission.outcome === 'rate-limited') {
      throw new SourceAdmissionLimitedError(admission.retryAfterSeconds)
    }
  })

  return createSteamPlayerEvidenceResolver(admittedBhapi)
}

function createWorkerBhApiClient(
  beforeRequest?: BhApiClientOptions['beforeRequest'],
  v1Queue: RequestQueue = bhapiV1Queue,
): BhApiClient {
  return new BhApiClient({
    apiKey,
    telemetry,
    v0Queue: bhapiV0Queue,
    v1Queue,
    beforeRequest,
    onRateLimited: ({ domain, retryAfterMs }) =>
      requestAdmission.pauseSource(domain, Math.max(1, Math.ceil(retryAfterMs / 1_000))),
  })
}

const playerFreshness = createPostgresPlayerFreshness(databases.main)
const profileViews = createPostgresProfileViews(databases.main)

const playerDiscoveryChecks = createPostgresPlayerDiscoverySource(databases.main)
const clanDiscoveryChecks = createPostgresClanDiscoverySource(databases.main)

const postgresReadiness = createPostgresReadiness(
  databases.main.sql,
  workerModules.flatMap((module) => module.migrations),
)

const workerId = `${hostname()}:${process.pid}`
const runtimeConfig = readRuntimeConfig(process.env)
let listener: Awaited<ReturnType<typeof operations.listen>> | undefined
const healthServer = { current: undefined as ReturnType<typeof serve> | undefined }

const lifecycle = createRuntimeLifecycle({
  ...runtimeConfig,
  readinessProbes: [{ name: 'postgres-schema', check: postgresReadiness.check }],
  closers: [
    {
      name: 'health-server',
      close: async () => {
        await healthServer.current?.stop(true)
      },
    },
    {
      name: 'postgres-listener',
      close: async () => {
        await listener?.unlisten()
      },
    },
    // after the job loops have drained and the listener is gone: nothing uses the databases any more
    { name: 'database-main', close: () => databases.main.close() },
    { name: 'database-renewals', close: () => databases.renewals.close() },
    { name: 'database-discovery', close: () => databases.discovery.close() },
    { name: 'telemetry', close: () => telemetry.shutdown(runtimeConfig.cleanupReserveMs) },
  ],
})

const health = new Hono()

health.route('/health', createHealthRoutes(lifecycle))

health.get('/metrics', async (context) => {
  if (!internalSecretValid(context.req.header('x-metrics-secret'), process.env.METRICS_SCRAPE_SECRET)) {
    return context.json({ error: 'unauthorized' }, 401)
  }

  try {
    const quota = await requestAdmission.inspectCurrentUsage()

    for (const item of quota.domains) {
      telemetry.metrics.set('source_quota_used', item.used, { domain: item.domain })
      telemetry.metrics.set('source_quota_limit', item.limit, { domain: item.domain })
    }
  } catch (error) {
    telemetry.logger.error('metrics.measurement.failed', error)
  }

  return context.body(renderPrometheus(telemetry.metrics.snapshot()), 200, {
    'content-type': 'text/plain; version=0.0.4; charset=utf-8',
    'cache-control': 'no-store',
  })
})

const healthFetch = instrumentHttpHandler(telemetry, 'operations-worker', health.fetch)

healthServer.current = serve({ port: readPort('HEALTH_PORT', process.env.HEALTH_PORT, 3001), fetch: healthFetch })
lifecycle.markReady()

let shutdownRequested = false

function requestShutdown(): void {
  if (shutdownRequested) {
    return
  }

  shutdownRequested = true
  lifecycle.beginShutdown()

  void lifecycle.shutdown().then(({ drained, cleanupCompleted, errors }) => {
    if (!drained || !cleanupCompleted) {
      process.exit(1)
    }

    if (errors.length > 0) {
      process.exitCode = 1
    }
  })
}

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, requestShutdown)
}

const discoveryReconciliationBackoff = createDiscoveryReconciliationBackoff({
  baseMs: discoveryConfig.reconciliationFailureBackoffMs,
  maxMs: discoveryConfig.reconciliationMaxFailureBackoffMs,
  operationStatus: operations.operationStatus,
})

const leaderboardSchedules = leaderboardScheduleDefinitions(rankingConfig.leaderboard)
const rankingRetentionSchedule = rankingRetentionScheduleDefinition(rankingConfig.retention)
const deepCrawlSchedules = leaderboardDeepCrawlScheduleDefinitions(rankingConfig.deepCrawl)

// the same rolling-window usage request admission enforces and source_quota_used reports
async function readV0SourceUsage() {
  const usage = await requestAdmission.inspectCurrentUsage()
  const v0 = usage.domains.find(({ domain }) => domain === 'brawlhalla-v0')

  if (!v0) {
    throw new Error('brawlhalla-v0 source admission is not configured')
  }

  return v0
}

const nameVerificationPlanner = createPlayerNameVerificationPlanner({
  config: playerConfig.nameVerification,
  readSourceUsage: readV0SourceUsage,
  readDemandIds: accounts.demand.readPlayerIds,
  verifications: playerNameVerifications,
  operations,
  telemetry,
})

const freshnessPlanner = createFreshnessPlanner({
  config: playerConfig.freshness,
  readSourceUsage: readV0SourceUsage,
  operations: createRecentlyViewedRefreshes(databases.main),
  profileViews,
  freshness: playerFreshness,
  telemetry,
})

const rankedCoveragePlanner = createRankedCoveragePlanner({
  config: playerConfig.rankedCoverage,
  readSourceUsage: readV0SourceUsage,
  readSourcePausedUntil: () => requestAdmission.sourcePausedUntil('brawlhalla-v0'),
  coverage: createPostgresRankedCoverage(databases.main),
  operations: createRankedCoverageRefreshes(databases.main),
  telemetry,
})

const operationRetentionPlanner = createOperationRetentionPlanner({
  retention: succeededRetention(workerJobs),
  rowsPerMinute: readOperationRetentionRowsPerMinute(process.env.OPERATION_RETENTION_ROWS_PER_MINUTE),
  prune: (retention, limit) => operations.pruneSucceededOperations(retention, limit),
  metrics: telemetry.metrics,
})

const planners = createPlanners({
  operations,
  actorAdmission: requestAdmission,
  primaryMonitoring: {
    readSnapshot: () => accounts.primaryMonitoring.readSnapshot(),
    reconcile: (snapshot) => reconcilePrimaryMonitoring(databases.main, snapshot),
  },
  discovery: {
    sources: { player: playerDiscoveryChecks, clan: clanDiscoveryChecks },
    checks: discoveryChecks,
    reconciliationBackoff: discoveryReconciliationBackoff,
    config: {
      projectionBatchSize: discoveryConfig.projectionBatchSize,
      reconciliationIntervalMs: discoveryConfig.reconciliationIntervalMs,
    },
  },
  statisticsCohort: { reconcile: () => reconcileStatisticsCohort(statistics, statisticsReservations, ranking.queries) },
  nameVerification: nameVerificationPlanner,
  freshness: freshnessPlanner,
  rankedCoverage: rankedCoveragePlanner,
  operationRetention: operationRetentionPlanner,
  schedules: {
    store: {
      leaderboard: (schedule) => reconcileLeaderboardSchedule(databases.main, schedule),
      retention: (schedule) => reconcileRankingRetentionSchedule(databases.main, schedule),
      disableRetention: (scheduleKey) => disableRankingRetentionSchedule(databases.main, scheduleKey),
      deepCrawl: (schedule) => reconcileLeaderboardDeepCrawlSchedule(databases.main, schedule),
      disableDeepCrawl: (scheduleKey) => disableLeaderboardDeepCrawlSchedule(databases.main, scheduleKey),
      clanWeeklySnapshot: (schedule) => reconcileClanWeeklySnapshotSchedule(databases.main, schedule),
    },
    leaderboard: leaderboardSchedules,
    rankingRetention: { config: rankingConfig.retention, definition: rankingRetentionSchedule },
    deepCrawl: { config: rankingConfig.deepCrawl, definitions: deepCrawlSchedules },
    clanWeeklySnapshot: clanWeeklySnapshotScheduleDefinition(),
  },
  telemetry,
})

try {
  await runOperationsWorker({
    operations,
    lifecycle,
    workerId,
    config: workerConfig,
    telemetry,
    onStall: (stalledForMs) => {
      telemetry.logger.error('operations_worker.stalled', new Error('Operations worker loops stopped progressing'), {
        stalledForMs,
      })

      process.exitCode = 1
      requestShutdown()
    },
    reconcile: () => runPlanners(planners, telemetry),
    ensureListener: async (onWakeup) => {
      listener ??= await operations.listen(onWakeup)
    },
    runOne: (repository, slotWorkerId, common) =>
      runOneJob(repository, slotWorkerId, jobRegistry, {
        ...common,
        sourceUnavailableRetryMs: workerConfig.sourceUnavailableRetryMs,
        sourceAdmission: requestAdmission,
      }),
  })
} catch (error) {
  telemetry.logger.error('operations_worker.fatal', error)
  process.exitCode = 1
} finally {
  requestShutdown()
  const result = await lifecycle.shutdown()

  if (!result.drained || !result.cleanupCompleted || result.errors.length > 0) {
    process.exitCode = 1
  }
}

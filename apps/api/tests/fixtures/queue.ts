import type { AccountsJobDependencies } from '@brawltome/accounts'
import { createAccountsJobs } from '@brawltome/accounts'
import type { DiscoveryJobDependencies } from '@brawltome/discovery'
import type { EsportsJobDependencies } from '@brawltome/esports'
import type { Database } from '@brawltome/foundation'
import type { InteractivePlayerRefreshJobDependencies } from '@brawltome/player'
import { createInteractivePlayerRefreshJob } from '@brawltome/player'
import type {
  JobDefinition,
  Lease,
  QueueWorker,
  RefreshOperationsDatabases,
  RunOneJobOptions,
  SourceAdmitter,
} from '@brawltome/queue'
import {
  createJobRegistry,
  createPostgresDeadLetterOperations,
  createPostgresRefreshOperations,
  defineJob,
  runOneJob,
  waitForRenewal,
} from '@brawltome/queue'
import { proofTestContract, testJobContract } from '@brawltome/queue/testing'
import type { LeaderboardOperationKind, RankingJobDependencies } from '@brawltome/ranking'
import { createLeaderboardCollectionJob, defaultDeepCrawlSlicePages } from '@brawltome/ranking'
import type { StatisticsJobDependencies } from '@brawltome/statistics'
import { createStatisticsJobs } from '@brawltome/statistics'
import { createTelemetry } from '@brawltome/telemetry'
import { createDeadLetterHooks } from '../../src/dead-letter-hooks'
import { jobContracts } from '../../src/job-contracts'
import type {
  WorkerAccountsDependencies,
  WorkerClanDependencies,
  WorkerPlayerDependencies,
  WorkerStatisticsDependencies,
} from '../../src/worker/job-list'
import { createWorkerJobs } from '../../src/worker/job-list'

type DiscoveryEffectChecks = DiscoveryJobDependencies['checks']

const noDiscoveryEffects: DiscoveryEffectChecks = {
  projectionEffectState: async () => 'none',
  reconciliationEffectApplied: async () => false,
}

const idleTelemetry = createTelemetry({ service: 'worker', drainIntervalMs: 0 })

type ProofEffects = AccountsJobDependencies['proofEffects']

const idleProofEffects: ProofEffects = {
  commit: async () => {
    throw new Error('this test never commits a proof effect')
  },
}

const idleAccounts: WorkerAccountsDependencies = {
  accounts: { resolvePrimaryPlayerVerification: async () => ({}) as never },
  createEvidenceResolver: () => ({ resolve: async () => null }),
  primaryMonitoring: { readSnapshot: async () => ({ observedAt: new Date(0), targets: [] }) },
  proofEffects: idleProofEffects,
}

export const idleClanWeeklySnapshotDependencies: WorkerClanDependencies['weeklySnapshot'] = {
  snapshots: {} as WorkerClanDependencies['weeklySnapshot']['snapshots'],
  sliceGuilds: 100,
  guildDelayMs: 0,
  waitBetweenGuilds: async () => {},
  waitBeforeGuildRetry: async () => {},
  retryTimings: { retryDelayMs: 0, sourceUnavailableRetryMs: 0 },
  now: () => new Date(),
  telemetry: idleTelemetry,
}

export const idleClanLeaderboardDependencies: WorkerClanDependencies['leaderboard'] = {
  database: {} as Database,
  wait: async () => {},
  now: () => new Date(),
  logger: idleTelemetry.logger,
  readMemberRatings: async () => [],
}

export const idlePlayerDependencies: WorkerPlayerDependencies = {
  rankedPlayers: {} as WorkerPlayerDependencies['rankedPlayers'],
  careerPlayers: {} as WorkerPlayerDependencies['careerPlayers'],
  createBrawlhallaClient: () => ({}) as ReturnType<WorkerPlayerDependencies['createBrawlhallaClient']>,
  verifyName: async () => undefined,
}

const idleSeasonPicks: WorkerStatisticsDependencies['seasonPicks'] = {
  database: {} as Database,
  waitBetweenPlayers: async () => {},
  now: () => new Date(),
  logger: idleTelemetry.logger,
}

const idleSeasonPicksSource: ReturnType<WorkerStatisticsDependencies['createBrawlhallaClient']> = {
  getPlayerStatsV1Payload: async () => {
    throw new Error('this test never reads season picks')
  },
}

export const idleStatisticsDependencies: WorkerStatisticsDependencies = {
  statistics: {} as StatisticsJobDependencies['statistics'],
  sourceAdmission: { admitSource: async () => ({ outcome: 'admitted' }) },
  collectEvidence: async () => {
    throw new Error('this test never collects Statistics evidence')
  },
  collectionPace: { waitMsForTurn: () => 0 },
  createBrawlhallaClient: () => idleSeasonPicksSource,
  seasonPicks: idleSeasonPicks,
}

// the esports jobs only reach the database when they run
export const idleEsportsDependencies: EsportsJobDependencies = { database: {} as Database, telemetry: idleTelemetry }

const idleLeaderboardDependencies: RankingJobDependencies['leaderboards'] = {
  publication: {} as RankingJobDependencies['leaderboards']['publication'],
  source: {
    fetchPage: async () => {
      throw new Error('this test never reads a leaderboard page')
    },
  },
  sourceAdmission: { admitSource: async () => ({ outcome: 'admitted' }) },
  waitForSourceAdmission: waitForRenewal,
  waitForSourceRetry: waitForRenewal,
  playerNames: { applyLeaderboardNames: async () => ({ changed: 0 }) },
  rankedStandings: { applyLeaderboardRanked: async () => ({ changed: 0 }) },
  teamModes: {
    applyLeaderboardSoloQueue: async () => ({ changed: 0 }),
    applyLeaderboardTeams: async () => ({ changed: 0 }),
  },
  progress: { read: async () => null, save: async () => {} },
  slicePages: defaultDeepCrawlSlicePages,
  pageDelayMs: 0,
  retryTimings: { retryDelayMs: 10, sourceUnavailableRetryMs: 60_000 },
  telemetry: idleTelemetry,
}

export const idleRankingDependencies: RankingJobDependencies = {
  retention: {
    store: { expireGenerations: async () => ({ outcome: 'lease-lost' }) },
    isEnabled: true,
    telemetry: idleTelemetry,
  },
  leaderboards: idleLeaderboardDependencies,
}

// a real collection job over the given stores and source, for tests that run one against real tables
export function createLeaderboardTestJob(
  kind: LeaderboardOperationKind,
  overrides: Partial<RankingJobDependencies['leaderboards']>,
): JobDefinition<unknown> {
  return createLeaderboardCollectionJob(kind, {
    ...idleLeaderboardDependencies,
    ...overrides,
  })
}

// the worker's Statistics jobs, for tests that run one against real stores
export function createStatisticsTestJobs(
  statistics: StatisticsJobDependencies['statistics'],
  overrides: Partial<StatisticsJobDependencies> = {},
): Array<JobDefinition<unknown>> {
  const seasonPicks = { ...idleSeasonPicks, createAdmittedSource: () => idleSeasonPicksSource }

  return createStatisticsJobs({ ...idleStatisticsDependencies, seasonPicks, statistics, ...overrides })
}

// the job list only runs these when a job executes, and these tests are about what the jobs tell claim
function createIdleWorkerJobs(discoveryChecks: DiscoveryEffectChecks): Array<JobDefinition<unknown>> {
  return createWorkerJobs({
    ranking: idleRankingDependencies,
    discovery: {
      work: {} as DiscoveryJobDependencies['work'],
      checks: discoveryChecks,
      playerSource: {} as DiscoveryJobDependencies['playerSource'],
      clanSource: {} as DiscoveryJobDependencies['clanSource'],
      leaseActive: async () => true,
    },
    clan: {
      clans: {} as WorkerClanDependencies['clans'],
      createBrawlhallaClient: () => ({}) as ReturnType<WorkerClanDependencies['createBrawlhallaClient']>,
      weeklySnapshot: idleClanWeeklySnapshotDependencies,
      leaderboard: idleClanLeaderboardDependencies,
    },
    accounts: idleAccounts,
    player: idlePlayerDependencies,
    statistics: idleStatisticsDependencies,
    esports: idleEsportsDependencies,
  })
}

// a job no module owns, for tests where any queued work will do
export const testJob = defineJob({
  ...testJobContract,
  failureCode: 'test_job_failed',
  async run(lease, tools) {
    const transition = await tools.queue.complete(lease)

    return transition === 'lease-lost' ? 'lease_lost' : 'succeeded'
  },
})

// the verification job under the old proof kind, a job any work class can run that writes one fenced effect row; give
// it accounts' own effect write, or one that throws or runs long
export function createProofJob(proofEffects: ProofEffects): JobDefinition<unknown> {
  const [verification] = createAccountsJobs({ ...idleAccounts, proofEffects })

  return { ...verification, ...proofTestContract }
}

// built the way the worker builds it, so expired leases read the same effect tables
export function createTestQueue(databases: RefreshOperationsDatabases, discovery = noDiscoveryEffects) {
  return createPostgresRefreshOperations(databases, {
    contracts: jobContracts,
    jobs: [...createIdleWorkerJobs(discovery), testJob, createProofJob(idleProofEffects)],
  })
}

// the dead letter operations the CLI builds, with every owner's guards and effect listings
export function createTestDeadLetters(database: Database) {
  return createPostgresDeadLetterOperations(database, createDeadLetterHooks())
}

// the worker's job list with no dependencies wired, for tests about which jobs exist rather than what they do
export function createTestJobs(): Array<JobDefinition<unknown>> {
  return [...createIdleWorkerJobs(noDiscoveryEffects), testJob, createProofJob(idleProofEffects)]
}

// the worker's dispatch, claiming the next due operation and running the job of its kind from the given list
export function runOneWithJobs(
  queue: QueueWorker,
  workerId: string,
  { jobs, ...options }: RunOneJobOptions & { jobs: ReadonlyArray<JobDefinition<unknown>> },
): Promise<boolean> {
  return runOneJob(queue, workerId, createJobRegistry(jobs), options)
}

function scriptedRankedSnapshot(brawlhallaId: number) {
  return {
    name: 'Scripted Player',
    brawlhalla_id: brawlhallaId,
    rating: 1000,
    peak_rating: 1000,
    tier: 'Gold 1',
    wins: 1,
    games: 2,
    region: 'US-E',
    global_rank: 100,
    region_rank: 20,
    legends: [],
    '2v2': [],
  }
}

function scriptedCareerSnapshot(brawlhallaId: number) {
  return {
    brawlhalla_id: brawlhallaId,
    name: 'Scripted Player',
    xp: 1,
    level: 1,
    xp_percentage: 0,
    games: 2,
    wins: 1,
    damagebomb: '0',
    damagemine: '0',
    damagespikeball: '0',
    damagesidekick: '0',
    hitsnowball: 0,
    kobomb: 0,
    komine: 0,
    kospikeball: 0,
    kosidekick: 0,
    kosnowball: 0,
    legends: [],
  }
}

// the real player refresh job with its stores stubbed, so a test can script what a section does at the source
export function createScriptedPlayerRefreshJob(
  runSection: (
    lease: Lease<unknown>,
    section: 'ranked' | 'stats',
    admitSource: SourceAdmitter,
  ) => Promise<void> = async () => undefined,
): JobDefinition<unknown> {
  let currentLease: Lease<unknown> | undefined

  const dependencies: InteractivePlayerRefreshJobDependencies = {
    rankedPlayers: {
      applySnapshot: async () => 'applied',
      recordChecked: async () => 'no-op',
    } as unknown as InteractivePlayerRefreshJobDependencies['rankedPlayers'],
    careerPlayers: {
      applySnapshot: async () => 'applied',
      recordChecked: async () => 'no-op',
    } as unknown as InteractivePlayerRefreshJobDependencies['careerPlayers'],
    createAdmittedSource: (admitSource) => ({
      getRanked: async (brawlhallaId, options) => {
        options.onAttempt()
        await runSection(currentLease as Lease<unknown>, 'ranked', admitSource)

        return scriptedRankedSnapshot(brawlhallaId)
      },
      getStats: async (brawlhallaId, options) => {
        options.onAttempt()
        await runSection(currentLease as Lease<unknown>, 'stats', admitSource)

        return scriptedCareerSnapshot(brawlhallaId)
      },
    }),
    isPrimaryMonitoringTarget: async () => true,
  }

  const job = createInteractivePlayerRefreshJob(dependencies) as JobDefinition<unknown>

  return defineJob<unknown>({
    ...job,
    run(lease, tools) {
      currentLease = lease

      return job.run(lease, tools)
    },
  })
}

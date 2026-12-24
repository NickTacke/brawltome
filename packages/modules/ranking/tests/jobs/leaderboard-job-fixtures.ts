import type { AttemptOutcome, JobDefinition, QueueWorker } from '@brawltome/queue'
import { runJobOnce } from '@brawltome/queue/testing'
import { createTelemetry } from '@brawltome/telemetry'
import type { LeaderboardOperationKind } from '../../domain/leaderboard-operation'
import type { RankingPublicationStore } from '../../domain/leaderboard-publication'
import type { LeaderboardCollectionJobDependencies } from '../../jobs/leaderboard-collection-job'
import { createLeaderboardCollectionJob } from '../../jobs/leaderboard-collection-job'
import type { LeaderboardDeepCrawlJobDependencies } from '../../jobs/leaderboard-deep-crawl-job'
import { createLeaderboardDeepCrawlJob, defaultDeepCrawlSlicePages } from '../../jobs/leaderboard-deep-crawl-job'

export type LeaderboardJobOverrides = Partial<
  LeaderboardCollectionJobDependencies & LeaderboardDeepCrawlJobDependencies
>

const idleTelemetry = createTelemetry({ service: 'worker', drainIntervalMs: 0 })

const leaderboardJobRetryTimings = { retryDelayMs: 10, sourceUnavailableRetryMs: 60_000 }

// a store where every region publishes and no region has an earlier board
export function stubPublication(overrides: Partial<RankingPublicationStore> = {}): RankingPublicationStore {
  return {
    readLatestRegionalBoards: async () => new Map(),
    publishRegion: async () => 'published',
    publishGeneration: async () => 'published',
    recordCollectionFailure: async () => 'recorded',
    ...overrides,
  }
}

function idleDependencies(): LeaderboardCollectionJobDependencies & LeaderboardDeepCrawlJobDependencies {
  return {
    source: {
      fetchPage: async () => {
        throw new Error('this test never reads a leaderboard page')
      },
    },
    sourceAdmission: { admitSource: async () => ({ outcome: 'admitted' }) },
    waitForSourceAdmission: async () => {},
    waitForSourceRetry: async () => {},
    telemetry: idleTelemetry,
    publication: stubPublication(),
    playerNames: {
      applyLeaderboardNames: async () => ({ changed: 0 }),
      fillMissingLeaderboardNames: async () => ({ changed: 0 }),
    },
    rankedStandings: { applyLeaderboardRanked: async () => ({ changed: 0 }) },
    teamModes: {
      applyLeaderboardSoloQueue: async () => ({ changed: 0 }),
      applyLeaderboardTeams: async () => ({ changed: 0 }),
    },
    progress: { read: async () => null, save: async () => {} },
    slicePages: defaultDeepCrawlSlicePages,
    pageDelayMs: 0,
    retryTimings: leaderboardJobRetryTimings,
  }
}

export function createTestLeaderboardJob(
  kind: string,
  overrides: LeaderboardJobOverrides = {},
): JobDefinition<unknown> {
  const dependencies = { ...idleDependencies(), ...overrides }

  if (kind === 'leaderboard-deep-crawl') {
    return createLeaderboardDeepCrawlJob(dependencies)
  }

  return createLeaderboardCollectionJob(kind as LeaderboardOperationKind, dependencies)
}

// claims the given lease through the queue and runs the leaderboard job of its kind on it
export function runLeaderboardJobOnce(
  operations: unknown,
  lease: { kind: string },
  overrides: LeaderboardJobOverrides = {},
): Promise<AttemptOutcome> {
  const job = createTestLeaderboardJob(lease.kind, overrides)

  return runJobOnce(operations as QueueWorker, job, {
    leaseMs: 1_000,
    retryDelayMs: 10,
    telemetry: overrides.telemetry,
  })
}

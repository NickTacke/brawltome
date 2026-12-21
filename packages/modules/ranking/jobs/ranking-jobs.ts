import type { JobDefinition } from '@brawltome/queue'
import { leaderboardOperationKinds } from '@brawltome/queue'
import type { LeaderboardCollectionJobDependencies } from './leaderboard-collection-job'
import { createLeaderboardCollectionJob } from './leaderboard-collection-job'
import type { LeaderboardDeepCrawlJobDependencies } from './leaderboard-deep-crawl-job'
import { createLeaderboardDeepCrawlJob } from './leaderboard-deep-crawl-job'
import type { RankingRetentionJobDependencies } from './ranking-retention-job'
import { createRankingRetentionJob } from './ranking-retention-job'

export type RankingJobDependencies = {
  retention: RankingRetentionJobDependencies
  leaderboards: LeaderboardCollectionJobDependencies & LeaderboardDeepCrawlJobDependencies
}

export function createRankingJobs(dependencies: RankingJobDependencies): Array<JobDefinition<unknown>> {
  const { retention, leaderboards } = dependencies

  const retentionJob = createRankingRetentionJob(retention)
  const collectionJobs = leaderboardOperationKinds.map((kind) => createLeaderboardCollectionJob(kind, leaderboards))
  const deepCrawlJob = createLeaderboardDeepCrawlJob(leaderboards)

  return [retentionJob, ...collectionJobs, deepCrawlJob]
}

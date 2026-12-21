import { describe, expect, test } from 'bun:test'
import { leaderboardOperationKinds } from '../../domain/leaderboard-operation'
import type { RankingJobDependencies } from '../../jobs/ranking-jobs'
import { createRankingJobs } from '../../jobs/ranking-jobs'

describe('createRankingJobs', () => {
  test('builds retention, one collection job per leaderboard kind and the deep crawl', () => {
    const jobs = createRankingJobs({
      retention: {} as RankingJobDependencies['retention'],
      leaderboards: {} as RankingJobDependencies['leaderboards'],
    })

    expect(jobs.map((job) => job.kind)).toEqual([
      'ranking-retention',
      ...leaderboardOperationKinds,
      'leaderboard-deep-crawl',
    ])
  })
})

import { describe, expect, test } from 'bun:test'
import type { PlayerJobDependencies } from '../../jobs/player-jobs'
import { createPlayerJobs } from '../../jobs/player-jobs'

describe('createPlayerJobs', () => {
  test('builds the refresh, ranked pulse and name verification jobs', () => {
    const jobs = createPlayerJobs({} as PlayerJobDependencies)

    expect(jobs.map((job) => job.kind)).toEqual([
      'interactive-player-refresh',
      'ranked-player-pulse',
      'player-name-verification',
    ])
  })
})

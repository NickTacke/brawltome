import { describe, expect, test } from 'bun:test'
import type { ClanJobDependencies } from '../../jobs/clan-jobs'
import { createClanJobs } from '../../jobs/clan-jobs'

describe('createClanJobs', () => {
  test('builds the refresh, weekly snapshot and leaderboard jobs', () => {
    const jobs = createClanJobs({
      clans: {} as ClanJobDependencies['clans'],
      createAdmittedSource: () => ({}) as ReturnType<ClanJobDependencies['createAdmittedSource']>,
      weeklySnapshot: {} as ClanJobDependencies['weeklySnapshot'],
      leaderboard: {} as ClanJobDependencies['leaderboard'],
    })

    expect(jobs.map((job) => job.kind)).toEqual([
      'clan-refresh',
      'clan-weekly-snapshot',
      'clan-leaderboard',
      'clan-leaderboard-refresh',
    ])
  })
})

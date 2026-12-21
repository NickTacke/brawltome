import { describe, expect, test } from 'bun:test'
import type { DiscoveryJobDependencies } from '../../jobs/discovery-jobs'
import { createDiscoveryJobs } from '../../jobs/discovery-jobs'

describe('createDiscoveryJobs', () => {
  test('builds the player and clan projection jobs and the reconciliation job', () => {
    const jobs = createDiscoveryJobs({
      work: {} as DiscoveryJobDependencies['work'],
      checks: {} as DiscoveryJobDependencies['checks'],
      playerSource: {} as DiscoveryJobDependencies['playerSource'],
      clanSource: {} as DiscoveryJobDependencies['clanSource'],
      leaseActive: async () => true,
    })

    expect(jobs.map((job) => job.kind)).toEqual([
      'player-discovery-projection',
      'clan-discovery-projection',
      'discovery-reconciliation',
    ])
  })
})

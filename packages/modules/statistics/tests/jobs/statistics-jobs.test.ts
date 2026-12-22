import { describe, expect, test } from 'bun:test'
import type { StatisticsJobDependencies } from '../../jobs/statistics-jobs'
import { createStatisticsJobs } from '../../jobs/statistics-jobs'
import { statisticsLease } from './job-fixtures'

describe('createStatisticsJobs', () => {
  test('builds the five jobs, and collection reaches the given source admission and evidence collector', async () => {
    const collected: string[] = []
    const reservationKeys: string[] = []

    const statistics = {
      preflightCollection: async () => 'missing',
      preflightCollectionAttempt: async () => 'allowed',
      recordCollectionAttempt: async () => 'recorded',
      commitObservation: async () => 'applied',
    } as unknown as StatisticsJobDependencies['statistics']

    const jobs = createStatisticsJobs({
      statistics,
      sourceAdmission: {
        admitSource: async (input) => {
          reservationKeys.push(input.reservationKey)

          return { outcome: 'admitted' }
        },
      },
      collectEvidence: async (lease) => {
        collected.push(lease.kind)

        return {} as never
      },
      collectionPace: { waitMsForTurn: () => 0 },
      seasonPicks: {} as StatisticsJobDependencies['seasonPicks'],
    })

    expect(jobs.map((job) => job.kind)).toEqual([
      'statistics-ranked-collection',
      'statistics-lifetime-collection',
      'statistics-publication',
      'statistics-legend-meta-publication',
      'season-picks',
    ])

    expect(jobs.every((job) => job.workClasses.length === 1 && job.workClasses[0] === 'global-statistics')).toBe(true)

    const lease = statisticsLease('statistics-ranked-collection', { cohortId: 'cohort', brawlhallaId: 42 })

    const tools = {
      queue: { renew: async () => 'renewed', complete: async () => 'transitioned' },
      leaseMs: 1_000,
      retryDelayMs: 10,
      signal: new AbortController().signal,
      createSourceAdmitter: () => async () => {},
      watchLease: () => () => {},
    }

    expect(await jobs[0].run(lease, tools as never)).toBe('succeeded')
    expect(collected).toEqual(['statistics-ranked-collection'])
    expect(reservationKeys).toEqual([`${lease.operationId}:${lease.attemptNumber}:statistics-ranked-collection`])
  })
})

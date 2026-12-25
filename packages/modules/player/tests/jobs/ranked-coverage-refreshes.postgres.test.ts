import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import type { TestDatabase } from '@brawltome/foundation/testing'
import { createTestDatabase } from '@brawltome/foundation/testing'
import { createPostgresRefreshOperations } from '@brawltome/queue'
import { interactivePlayerRefreshContract } from '../../index'
import { activeBackgroundPlayerRefreshes, activeInteractivePlayerRefreshes } from '../../jobs/active-player-refreshes'
import { createPlayerRefreshReservations } from '../../jobs/player-refresh-reservation'
import { enqueueRankedCoverageRefresh, recentRankedCoverageAttempts } from '../../jobs/ranked-coverage-refreshes'
import { enqueueRecentlyViewedRefreshes } from '../../jobs/recently-viewed-refreshes'
import { playerTestModules } from '../test-modules'

let database: TestDatabase

const admission = {
  totalConcurrency: 8,
  interactiveReservation: 2,
  classConcurrency: {
    interactive: 4,
    'primary-monitoring': 2,
    leaderboard: 1,
    'global-statistics': 1,
    projection: 2,
    maintenance: 1,
  },
  backgroundWeights: {
    'primary-monitoring': 8,
    leaderboard: 4,
    'global-statistics': 2,
    projection: 4,
    maintenance: 1,
  },
} as const

beforeAll(async () => {
  database = await createTestDatabase({ label: 'ranked_coverage', modules: playerTestModules })
}, 30_000)

afterAll(async () => {
  await database?.drop()
})

describe('ranked coverage operations', () => {
  test('enqueues a ranked-only background refresh once per player', async () => {
    const operations = createPostgresRefreshOperations(
      { database },
      { contracts: [], jobs: [interactivePlayerRefreshContract] },
    )

    expect(await enqueueRankedCoverageRefresh(database, 100)).toBe(true)
    expect(await enqueueRankedCoverageRefresh(database, 100)).toBe(false)

    const lease = await operations.claim('worker', 1_000, admission)

    expect(lease).toMatchObject({
      kind: 'interactive-player-refresh',
      workClass: 'primary-monitoring',
      payload: { cohort: 'ranked-coverage', brawlhallaId: 100, staleSections: ['ranked'] },
      provenance: { source: 'ranked-coverage' },
    })

    await expect(enqueueRankedCoverageRefresh(database, 0)).rejects.toThrow('brawlhallaId must be a positive integer')
  })

  test('counts background refreshes of every cohort, apart from interactive ones', async () => {
    const backgroundBefore = await activeBackgroundPlayerRefreshes(database)
    const interactiveBefore = await activeInteractivePlayerRefreshes(database)

    expect(await enqueueRankedCoverageRefresh(database, 200)).toBe(true)
    expect(await enqueueRecentlyViewedRefreshes(database, [201])).toEqual([201])

    expect(await activeBackgroundPlayerRefreshes(database)).toBe(backgroundBefore + 2)
    expect(await activeInteractivePlayerRefreshes(database)).toBe(interactiveBefore)

    await database.sql`
      UPDATE queue.operations SET work_class = 'interactive'
      WHERE payload->>'brawlhallaId' = '200'
    `

    expect(await activeBackgroundPlayerRefreshes(database)).toBe(backgroundBefore + 1)
    expect(await activeInteractivePlayerRefreshes(database)).toBe(interactiveBefore + 1)
  })

  test('stops counting a visitor reservation once its admission window has passed', async () => {
    const before = await activeInteractivePlayerRefreshes(database)

    const reservation = await createPlayerRefreshReservations(database).reserveInteractivePlayerRefresh({
      brawlhallaId: 250,
      dedupeKey: 'player:250:visit',
      operationKey: 'player:250:visit',
      staleSections: ['ranked'],
      provenance: { source: 'interactive-api' },
      reservationTtlSeconds: 30,
    })

    expect(reservation.outcome).toBe('reserved')
    expect(await activeInteractivePlayerRefreshes(database)).toBe(before + 1)

    // nobody asks for this player again, so the expired reservation is never rejected
    await database.sql`
      UPDATE queue.operations SET reservation_expires_at = clock_timestamp() - interval '1 second'
      WHERE dedupe_key = 'player:250:visit'
    `

    expect(await activeInteractivePlayerRefreshes(database)).toBe(before)
  })

  test('reads the planner attempts and dead letters of its own refreshes only', async () => {
    expect(await enqueueRankedCoverageRefresh(database, 300)).toBe(true)
    expect(await enqueueRecentlyViewedRefreshes(database, [301])).toEqual([301])

    await database.sql`
      UPDATE queue.operations SET status = 'dead_letter', completed_at = clock_timestamp()
      WHERE payload->>'brawlhallaId' IN ('300', '301')
    `

    const attempts = await recentRankedCoverageAttempts(database, { windowDays: 7 })

    expect(attempts.find(({ brawlhallaId }) => brawlhallaId === 300)).toEqual({
      brawlhallaId: 300,
      lastPlannedAt: expect.any(Date),
      lastFailedAt: expect.any(Date),
    })

    expect(attempts.find(({ brawlhallaId }) => brawlhallaId === 301)).toBeUndefined()
  })
})

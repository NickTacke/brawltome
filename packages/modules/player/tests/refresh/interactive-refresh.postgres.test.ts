import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import type { TestDatabase } from '@brawltome/foundation/testing'
import { createTestDatabase } from '@brawltome/foundation/testing'
import { createPostgresRefreshOperations, queueModule } from '@brawltome/queue'
import { playerModule } from '../../index'
import { interactivePlayerRefreshContract } from '../../jobs/interactive-player-refresh-contract'
import { createPlayerRefreshReservations } from '../../jobs/player-refresh-reservation'
import { createRankedCoverageRefreshes } from '../../jobs/ranked-coverage-refreshes'
import type { RequesterAdmission } from '../../refresh/interactive-refresh'
import { requestInteractivePlayerRefresh } from '../../refresh/interactive-refresh'

const admission = {
  totalConcurrency: 4,
  interactiveReservation: 1,
  classConcurrency: {
    interactive: 2,
    'primary-monitoring': 1,
    leaderboard: 1,
    'global-statistics': 1,
    projection: 1,
    maintenance: 1,
  },
  backgroundWeights: {
    'primary-monitoring': 1,
    leaderboard: 1,
    'global-statistics': 1,
    projection: 1,
    maintenance: 1,
  },
} as const

const verificationRequired = { outcome: 'verificationRequired', retry: { kind: 'verify' } } as const
const askAgainShortly = { outcome: 'temporarilyUnavailable', retry: { kind: 'after', afterSeconds: 2 } } as const

let database: TestDatabase

beforeAll(async () => {
  database = await createTestDatabase({ label: 'visitor_player_refresh', modules: [queueModule, playerModule] })
}, 30_000)

afterAll(async () => {
  await database?.drop()
})

type VisitorOptions = {
  staleSections?: Array<'ranked' | 'stats'>
  hasAdmission?: Parameters<typeof requestInteractivePlayerRefresh>[0]['hasAdmission']
  resolveRequester?: Parameters<typeof requestInteractivePlayerRefresh>[0]['resolveRequester']
  admission?: RequesterAdmission
  // collects the reservation keys the requester was charged under
  charges?: string[]
  // the reservations the request sees, to stage a refresh that appears after its first look
  reservations?: ReturnType<typeof createPlayerRefreshReservations>
}

function visitorRefresh(brawlhallaId: number, options: VisitorOptions = {}) {
  const staleSections = options.staleSections ?? ['ranked', 'stats']
  const requesterAdmission = options.admission ?? { outcome: 'admitted' }

  return requestInteractivePlayerRefresh({
    brawlhallaId,
    dedupeKey: `player:${brawlhallaId}:visit:${staleSections.join(',')}`,
    staleSections,
    provenance: { source: 'interactive-api' },
    playerRefreshReservations: options.reservations ?? createPlayerRefreshReservations(database),
    hasAdmission: options.hasAdmission ?? (async () => false),
    resolveRequester:
      options.resolveRequester ??
      (() => ({
        admit: async (reservationKey) => {
          options.charges?.push(reservationKey)

          return requesterAdmission
        },
      })),
  })
}

async function readOperation(operationId: string) {
  const [row] = await database.sql<Array<{ work_class: string; status: string; payload: unknown }>>`
    SELECT work_class, status, payload FROM queue.operations WHERE id = ${operationId}
  `

  return row
}

async function queueCoverage(brawlhallaId: number): Promise<string> {
  expect(await createRankedCoverageRefreshes(database).enqueueRankedCoverageRefresh(brawlhallaId)).toBe(true)

  const [row] = await database.sql<Array<{ id: string }>>`
    SELECT id FROM queue.operations
    WHERE provenance->>'source' = 'ranked-coverage' AND payload->>'brawlhallaId' = ${String(brawlhallaId)}
  `

  return row.id
}

// a worker claims the operation; the other tests' work is settled first so the claim reaches it
async function startOnWorker(operationId: string): Promise<void> {
  await database.sql`
    UPDATE queue.operations
    SET status = 'succeeded', completed_at = clock_timestamp(), lease_owner = NULL, lease_expires_at = NULL,
        reservation_token = NULL, reservation_expires_at = NULL
    WHERE id <> ${operationId} AND status IN ('pending', 'awaiting_admission', 'leased')
  `

  const operations = createPostgresRefreshOperations(
    { database },
    { operationKinds: [], jobs: [interactivePlayerRefreshContract] },
  )

  const lease = await operations.claim('worker', 30_000, admission)

  expect(lease?.operationId).toBe(operationId)
}

describe('a visitor refresh beside a ranked coverage refresh', () => {
  test('takes over a queued coverage refresh, widens it to their sections and drops its cohort', async () => {
    const coverageId = await queueCoverage(1001)

    expect(await visitorRefresh(1001)).toEqual({
      outcome: 'alreadyRefreshing',
      operationId: coverageId,
      retry: { kind: 'poll', afterSeconds: 2 },
    })

    // a refresh a visitor waits on pages like any visitor refresh, not under the coverage rate
    expect(await readOperation(coverageId)).toEqual({
      work_class: 'interactive',
      status: 'pending',
      payload: { brawlhallaId: 1001, staleSections: ['ranked', 'stats'] },
    })
  })

  test('leaves a queued coverage refresh alone for a request that fails verification', async () => {
    const coverageId = await queueCoverage(1004)

    expect(await visitorRefresh(1004, { resolveRequester: () => ({ refusal: verificationRequired }) })).toEqual(
      verificationRequired,
    )

    expect(await readOperation(coverageId)).toMatchObject({
      work_class: 'primary-monitoring',
      payload: { cohort: 'ranked-coverage', staleSections: ['ranked'] },
    })
  })

  test('leaves a queued coverage refresh alone for a rate-limited request', async () => {
    const coverageId = await queueCoverage(1005)
    const limited = { outcome: 'rate-limited', retryAfterSeconds: 40 } as const

    expect(await visitorRefresh(1005, { admission: limited })).toEqual({
      outcome: 'rateLimited',
      retry: { kind: 'after', afterSeconds: 40 },
    })

    expect(await readOperation(coverageId)).toMatchObject({
      work_class: 'primary-monitoring',
      payload: { cohort: 'ranked-coverage', staleSections: ['ranked'] },
    })
  })

  test('lets an overlay lookup wait on a queued coverage refresh without a charge or a change', async () => {
    const coverageId = await queueCoverage(1006)
    const charges: string[] = []

    // ranked alone is what the coverage refresh fetches, so the lookup waits on it as it is
    expect(await visitorRefresh(1006, { staleSections: ['ranked'], charges })).toMatchObject({
      outcome: 'alreadyRefreshing',
      operationId: coverageId,
    })

    expect(charges).toEqual([])

    expect(await readOperation(coverageId)).toMatchObject({
      work_class: 'primary-monitoring',
      payload: { cohort: 'ranked-coverage', staleSections: ['ranked'] },
    })

    // a visitor who also needs stats takes it over
    expect(await visitorRefresh(1006, { charges })).toMatchObject({
      outcome: 'alreadyRefreshing',
      operationId: coverageId,
    })

    expect(charges).toEqual([`player:1006:visit:ranked,stats:takeover:${coverageId}`])

    expect(await readOperation(coverageId)).toMatchObject({
      work_class: 'interactive',
      payload: { brawlhallaId: 1006, staleSections: ['ranked', 'stats'] },
    })
  })

  test('lets an unverified visitor wait on a queued refresh that already covers their sections', async () => {
    const coverageId = await queueCoverage(1008)

    const outcome = await visitorRefresh(1008, {
      staleSections: ['ranked'],
      resolveRequester: () => ({ refusal: verificationRequired }),
    })

    expect(outcome).toMatchObject({ outcome: 'alreadyRefreshing', operationId: coverageId })
  })

  test('activates an expired reservation the visitor was charged for, and leaves a live one to its request', async () => {
    const reservations = createPlayerRefreshReservations(database)

    for (const [brawlhallaId, reservationTtlSeconds, status] of [
      [1010, 30, 'awaiting_admission'],
      [1011, 0, 'pending'],
    ] as const) {
      const held = await reservations.reserveInteractivePlayerRefresh({
        dedupeKey: `player:${brawlhallaId}:visit:ranked,stats`,
        operationKey: `player:${brawlhallaId}:visit:ranked,stats`,
        brawlhallaId,
        staleSections: ['ranked', 'stats'],
        provenance: { source: 'interactive-api' },
        reservationTtlSeconds,
      })

      if (held.outcome !== 'reserved') {
        throw new Error('expected the reservation')
      }

      const outcome = await visitorRefresh(brawlhallaId, {
        hasAdmission: async (reservationKey) => reservationKey === held.operationId,
      })

      expect(outcome).toMatchObject({ outcome: 'alreadyRefreshing', operationId: held.operationId })
      expect(await readOperation(held.operationId)).toMatchObject({ status })
    }
  })

  test('asks the visitor to come back when another visitor reservation misses their sections', async () => {
    const reservations = createPlayerRefreshReservations(database)

    const held = await reservations.reserveInteractivePlayerRefresh({
      dedupeKey: 'player:1009:other-visitor',
      operationKey: 'player:1009:other-visitor',
      brawlhallaId: 1009,
      staleSections: ['stats'],
      provenance: { source: 'interactive-api' },
      reservationTtlSeconds: 30,
    })

    if (held.outcome !== 'reserved') {
      throw new Error('expected the other visitor reservation')
    }

    expect(await visitorRefresh(1009)).toEqual(askAgainShortly)

    // that visitor may still be rate-limited, and their reservation must then fail with their own sections
    expect(await readOperation(held.operationId)).toMatchObject({
      status: 'awaiting_admission',
      payload: { brawlhallaId: 1009, staleSections: ['stats'] },
    })
  })

  test('asks the visitor to come back when a running refresh misses one of their sections', async () => {
    const coverageId = await queueCoverage(1002)

    await startOnWorker(coverageId)

    expect(await visitorRefresh(1002)).toEqual(askAgainShortly)

    // ranked alone is what the running refresh fetches, so that visitor can wait on it
    expect(await visitorRefresh(1002, { staleSections: ['ranked'] })).toMatchObject({
      outcome: 'alreadyRefreshing',
      operationId: coverageId,
    })

    expect(await readOperation(coverageId)).toMatchObject({ work_class: 'primary-monitoring', status: 'leased' })
  })

  test('checks the sections of a refresh that started after its first look', async () => {
    const coverageId = await queueCoverage(1007)

    await startOnWorker(coverageId)

    // the first look found nothing; the reservation then meets the running coverage refresh
    const reservations = createPlayerRefreshReservations(database)
    const lateReservations = { ...reservations, findActiveInteractivePlayerRefresh: async () => null }

    expect(await visitorRefresh(1007, { reservations: lateReservations })).toEqual(askAgainShortly)
  })

  test('reserves the visitor their own refresh when nothing holds the player', async () => {
    const outcome = await visitorRefresh(1003)

    if (outcome.outcome !== 'accepted') {
      throw new Error(`expected an accepted refresh, got ${outcome.outcome}`)
    }

    expect(await readOperation(outcome.operationId)).toMatchObject({
      work_class: 'interactive',
      payload: { brawlhallaId: 1003, staleSections: ['ranked', 'stats'] },
    })
  })
})

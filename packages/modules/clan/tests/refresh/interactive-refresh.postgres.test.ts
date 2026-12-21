import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import type { TestDatabase } from '@brawltome/foundation/testing'
import { createTestDatabase } from '@brawltome/foundation/testing'
import { queueModule } from '@brawltome/queue'
import { clanModule } from '../../index'
import { createClanRefreshReservations } from '../../jobs/clan-refresh-reservation'
import type { ClanRequesterAdmission, InteractiveClanRefreshRequest } from '../../refresh/interactive-refresh'
import { requestInteractiveClanRefresh } from '../../refresh/interactive-refresh'

const verificationRequired = { outcome: 'verificationRequired', retry: { kind: 'verify' } } as const

let database: TestDatabase

beforeAll(async () => {
  database = await createTestDatabase({ label: 'clan_interactive_refresh', modules: [queueModule, clanModule] })
}, 30_000)

afterAll(async () => {
  await database?.drop()
})

type RequestOptions = Partial<InteractiveClanRefreshRequest> & {
  admission?: ClanRequesterAdmission
  // collects the reservation keys the requester was charged under
  charges?: string[]
}

function clanRefresh(clanId: number, options: RequestOptions = {}) {
  const { admission, charges, ...overrides } = options

  return requestInteractiveClanRefresh({
    clanId,
    dedupeKey: `clan:${clanId}:visit`,
    staleSections: ['profile', 'roster'],
    provenance: { source: 'interactive-api' },
    reservations: createClanRefreshReservations(database),
    hasAdmission: async () => false,
    resolveRequester: () => ({
      admit: async (reservationKey) => {
        charges?.push(reservationKey)

        return admission ?? { outcome: 'admitted' }
      },
    }),
    ...overrides,
  })
}

async function readOperation(operationId: string) {
  const [row] = await database.sql<Array<{ status: string; error_code: string | null }>>`
    SELECT status, last_error->>'code' AS error_code FROM queue.operations WHERE id = ${operationId}
  `

  return row
}

function reserveUnactivated(clanId: number, reservationTtlSeconds: number) {
  return createClanRefreshReservations(database).reserveClanRefresh({
    dedupeKey: `clan:${clanId}:visit`,
    operationKey: `clan:${clanId}:visit`,
    clanId,
    staleSections: ['profile', 'roster'],
    provenance: { source: 'interactive-api' },
    reservationTtlSeconds,
  })
}

describe('requestInteractiveClanRefresh', () => {
  test('reserves, charges and activates a new refresh', async () => {
    const charges: string[] = []
    const outcome = await clanRefresh(2001, { charges })

    expect(outcome).toMatchObject({ outcome: 'accepted', retry: { kind: 'poll', afterSeconds: 2 } })

    const operationId = outcome.outcome === 'accepted' ? outcome.operationId : ''

    expect(charges).toEqual([operationId])
    expect(await readOperation(operationId)).toMatchObject({ status: 'pending' })
  })

  test('waits on a refresh with the same key without asking or charging again', async () => {
    const first = await clanRefresh(2002)
    const charges: string[] = []
    let asked = false

    const second = await clanRefresh(2002, {
      charges,
      resolveRequester: () => {
        asked = true

        return { refusal: verificationRequired }
      },
    })

    expect(second).toEqual({
      outcome: 'alreadyRefreshing',
      operationId: first.outcome === 'accepted' ? first.operationId : '',
      retry: { kind: 'poll', afterSeconds: 2 },
    })

    expect(asked).toBe(false)
    expect(charges).toEqual([])
  })

  test('activates an expired reservation the requester was charged for but that never got activated', async () => {
    const reserved = await reserveUnactivated(2003, 0)
    const operationId = reserved.outcome === 'reserved' ? reserved.operationId : ''

    const outcome = await clanRefresh(2003, {
      hasAdmission: async (reservationKey) => reservationKey === operationId,
    })

    expect(outcome).toMatchObject({ outcome: 'alreadyRefreshing', operationId })
    expect(await readOperation(operationId)).toMatchObject({ status: 'pending' })
  })

  test('waits on a live reservation, charged or not, and leaves its activation to its own request', async () => {
    for (const [clanId, isCharged] of [
      [2008, false],
      [2009, true],
    ] as const) {
      const reserved = await reserveUnactivated(clanId, 30)
      const operationId = reserved.outcome === 'reserved' ? reserved.operationId : ''
      let asked = false

      const outcome = await clanRefresh(clanId, {
        hasAdmission: async () => isCharged,
        resolveRequester: () => {
          asked = true

          return { refusal: verificationRequired }
        },
      })

      expect(outcome).toMatchObject({ outcome: 'alreadyRefreshing', operationId })
      expect(asked).toBe(false)
      expect(await readOperation(operationId)).toMatchObject({ status: 'awaiting_admission' })
    }
  })

  test('replaces an expired reservation nobody was charged for', async () => {
    const expired = await reserveUnactivated(2004, 0)
    const expiredId = expired.outcome === 'reserved' ? expired.operationId : ''

    const outcome = await clanRefresh(2004)

    expect(outcome).toMatchObject({ outcome: 'accepted' })
    expect(outcome.outcome === 'accepted' ? outcome.operationId : expiredId).not.toBe(expiredId)

    expect(await readOperation(expiredId)).toEqual({
      status: 'dead_letter',
      error_code: 'admission_reservation_expired',
    })
  })

  test('rejects the reservation when the requester is rate limited', async () => {
    const charges: string[] = []

    const outcome = await clanRefresh(2005, {
      charges,
      admission: { outcome: 'rate-limited', retryAfterSeconds: 40 },
    })

    expect(outcome).toEqual({ outcome: 'rateLimited', retry: { kind: 'after', afterSeconds: 40 } })
    expect(await readOperation(charges[0])).toEqual({ status: 'dead_letter', error_code: 'actor_rate_limited' })
  })

  test('answers a refusal without reserving anything', async () => {
    const outcome = await clanRefresh(2006, { resolveRequester: () => ({ refusal: verificationRequired }) })

    expect(outcome).toEqual(verificationRequired)

    const [{ count }] = await database.sql<Array<{ count: number }>>`
      SELECT count(*)::int AS count FROM queue.operations WHERE dedupe_key = 'clan:2006:visit'
    `

    expect(count).toBe(0)
  })

  test('reports a failure as temporarily unavailable', async () => {
    const errors: unknown[] = []

    const outcome = await clanRefresh(2007, {
      resolveRequester: () => Promise.reject(new Error('admission down')),
      onError: (error) => errors.push(error),
    })

    expect(outcome).toEqual({ outcome: 'temporarilyUnavailable', retry: { kind: 'after', afterSeconds: 30 } })
    expect(errors).toHaveLength(1)
  })
})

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

  test('waits on a live reservation, and on an expired one the requester was charged for, without changing it', async () => {
    for (const [clanId, reservationTtlSeconds, isCharged] of [
      [2008, 30, false],
      [2009, 30, true],
      [2010, 0, true],
    ] as const) {
      const reserved = await reserveUnactivated(clanId, reservationTtlSeconds)

      if (reserved.outcome !== 'reserved') {
        throw new Error('expected the reservation')
      }

      let asked = false

      const outcome = await clanRefresh(clanId, {
        hasAdmission: async () => isCharged,
        resolveRequester: () => {
          asked = true

          return { refusal: verificationRequired }
        },
      })

      expect(outcome).toMatchObject({ outcome: 'alreadyRefreshing', operationId: reserved.operationId })
      expect(asked).toBe(false)
      expect(await readOperation(reserved.operationId)).toMatchObject({ status: 'awaiting_admission' })
    }
  })

  test('replaces an expired reservation nobody was charged for', async () => {
    const expired = await reserveUnactivated(2004, 0)

    if (expired.outcome !== 'reserved') {
      throw new Error('expected the reservation')
    }

    const outcome = await clanRefresh(2004)

    if (outcome.outcome !== 'accepted') {
      throw new Error(`expected an accepted refresh, got ${outcome.outcome}`)
    }

    expect(outcome.operationId).not.toBe(expired.operationId)

    expect(await readOperation(expired.operationId)).toEqual({
      status: 'dead_letter',
      error_code: 'admission_reservation_expired',
    })
  })

  test('waits on a refresh that was reserved between the check and its own reservation', async () => {
    const first = await clanRefresh(2011)
    const reservations = createClanRefreshReservations(database)
    const charges: string[] = []

    const second = await clanRefresh(2011, {
      charges,
      reservations: { ...reservations, findActiveClanRefresh: async () => null },
    })

    expect(second).toMatchObject({
      outcome: 'alreadyRefreshing',
      operationId: first.outcome === 'accepted' ? first.operationId : '',
    })

    expect(charges).toEqual([])
  })

  test('answers temporarily unavailable when its reservation was lost before activating', async () => {
    const reservations = createClanRefreshReservations(database)

    const outcome = await clanRefresh(2012, {
      reservations: { ...reservations, activateClanRefresh: async () => 'lease-lost' as const },
    })

    expect(outcome).toEqual({ outcome: 'temporarilyUnavailable', retry: { kind: 'after', afterSeconds: 30 } })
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

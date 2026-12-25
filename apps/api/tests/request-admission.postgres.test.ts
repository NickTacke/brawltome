import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'bun:test'
import { randomUUID } from 'node:crypto'
import { accountsModule, createPostgresAccounts } from '@brawltome/accounts'
import type { Database } from '@brawltome/foundation'
import type { TestDatabase } from '@brawltome/foundation/testing'
import { createTestDatabase, openTestClient } from '@brawltome/foundation/testing'
import { createPlayerRefreshReservations } from '@brawltome/player'
import { queueModule } from '@brawltome/queue'
import { proofTestContract } from '@brawltome/queue/testing'
import type { LeaderboardPageSource } from '@brawltome/ranking'
import { leaderboardCollectionContract } from '@brawltome/ranking'
import { createPostgresRequestAdmission, requestAdmissionModule } from '@brawltome/request-admission'
import postgres from 'postgres'
import { reconcileInteractiveAdmissions } from '../src/worker/interactive-admissions'
import {
  createLeaderboardTestJob,
  createProofJob,
  createScriptedPlayerRefreshJob,
  createTestDeadLetters,
  createTestQueue,
  runOneWithJobs,
} from './fixtures/queue'

const testAdmission = {
  totalConcurrency: 2,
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

let database: TestDatabase
let connectionString = ''

const playerRefreshes = (client: Database = database) => createPlayerRefreshReservations(client)

beforeAll(async () => {
  database = await createTestDatabase({
    label: 'request_admission',
    modules: [queueModule, requestAdmissionModule, accountsModule],
  })

  connectionString = database.connectionString
})

afterAll(async () => {
  await database?.drop()
})

beforeEach(async () => {
  const control = postgres(connectionString, { max: 1 })

  try {
    await control.unsafe('ALTER TABLE queue.dead_letter_actions DISABLE TRIGGER USER')

    await control.unsafe(
      'TRUNCATE request_admission.source_backoffs, request_admission.actor_reservations, request_admission.source_reservations, request_admission.actor_windows, queue.interactive_refresh_effects, accounts.proof_effects, queue.attempts, queue.operations CASCADE',
    )

    await control.unsafe('ALTER TABLE queue.dead_letter_actions ENABLE TRIGGER USER')
  } finally {
    await control.end()
  }
})

async function readActorUnits(): Promise<number> {
  const [row] = await database.sql<Array<{ units: number }>>`
    SELECT coalesce(sum(units), 0)::integer AS units FROM request_admission.actor_windows
  `

  return row.units
}

describe('PostgreSQL interactive refresh admission', () => {
  test('reports only current-window bounded source quota use', async () => {
    const admission = createPostgresRequestAdmission(database, {
      authenticatedIpLimit: 120,
      sourceLimits: { 'brawlhalla-v0': 3, 'brawlhalla-v1': 5 },
    })

    await admission.admitSource({ domain: 'brawlhalla-v0', reservationKey: randomUUID(), units: 2 })
    const usage = await admission.inspectCurrentUsage()

    expect(usage.domains).toEqual([
      { domain: 'brawlhalla-v0', used: 2, limit: 3 },
      { domain: 'brawlhalla-v1', used: 0, limit: 5 },
    ])

    expect(new Date(usage.observedAt).getTime()).toBeGreaterThanOrEqual(new Date(usage.windowStartedAt).getTime())
  })

  test('50 concurrent duplicates reserve one operation and consume actor/source once', async () => {
    const admission = createPostgresRequestAdmission(database, {
      authenticatedIpLimit: 120,
      sourceLimits: { 'brawlhalla-v0': 180, 'brawlhalla-v1': 300 },
    })

    const dedupeKey = `player:42:${randomUUID()}`

    const attempts = await Promise.all(
      Array.from({ length: 50 }, async () => {
        const reserved = await playerRefreshes().reserveInteractivePlayerRefresh({
          dedupeKey,
          operationKey: dedupeKey,
          brawlhallaId: 42,
          staleSections: ['ranked', 'stats'],
          provenance: { source: 'integration-test' },
          reservationTtlSeconds: 30,
        })

        if (reserved.outcome === 'already-active') {
          return reserved
        }

        const actor = await admission.admitActor(
          { kind: 'verified-anonymous', ip: '203.0.113.42' },
          reserved.operationId,
        )

        expect(actor.outcome).toBe('admitted')

        const source = await admission.admitSource({
          domain: 'brawlhalla-v0',
          reservationKey: reserved.operationId,
          units: 2,
        })

        expect(source.outcome).toBe('admitted')

        expect(
          await playerRefreshes().activateInteractivePlayerRefresh(reserved.operationId, reserved.reservationToken),
        ).toBe('transitioned')

        return reserved
      }),
    )

    expect(attempts.filter(({ outcome }) => outcome === 'reserved')).toHaveLength(1)
    expect(attempts.filter(({ outcome }) => outcome === 'already-active')).toHaveLength(49)
    expect(new Set(attempts.map(({ operationId }) => operationId)).size).toBe(1)

    expect(await readActorUnits()).toBe(1)

    expect((await admission.inspectCurrentUsage()).domains).toEqual([
      { domain: 'brawlhalla-v0', used: 2, limit: 180 },
      { domain: 'brawlhalla-v1', used: 0, limit: 300 },
    ])
  })

  test('authenticated account and IP ceilings commit atomically', async () => {
    const admission = createPostgresRequestAdmission(database, {
      authenticatedIpLimit: 1,
      sourceLimits: { 'brawlhalla-v0': 180 },
    })

    expect(
      await admission.admitActorOnce({ kind: 'authenticated', accountId: 'account-a', ip: '203.0.113.7' }),
    ).toEqual({
      outcome: 'admitted',
    })

    expect(
      await admission.admitActorOnce({ kind: 'authenticated', accountId: 'account-b', ip: '203.0.113.7' }),
    ).toMatchObject({ outcome: 'rate-limited', retryAfterSeconds: expect.any(Number) })

    expect(await readActorUnits()).toBe(2)
  })

  test('profile views have their own per-IP budget, apart from refreshes', async () => {
    const admission = createPostgresRequestAdmission(database, {
      authenticatedIpLimit: 120,
      sourceLimits: { 'brawlhalla-v0': 180 },
    })

    const viewer = { kind: 'profile-view', ip: '203.0.113.90' } as const

    for (let view = 0; view < 20; view++) {
      expect(await admission.admitActorOnce(viewer)).toEqual({ outcome: 'admitted' })
    }

    expect(await admission.admitActorOnce(viewer)).toMatchObject({
      outcome: 'rate-limited',
      retryAfterSeconds: expect.any(Number),
    })

    expect(await admission.admitActorOnce({ kind: 'profile-view', ip: '203.0.113.91' })).toEqual({
      outcome: 'admitted',
    })

    expect(await admission.admitActor({ kind: 'verified-anonymous', ip: '203.0.113.90' }, randomUUID())).toEqual({
      outcome: 'admitted',
    })
  })

  test('a replay api client spends the budget its key carries, apart from every other client', async () => {
    const admission = createPostgresRequestAdmission(database, {
      authenticatedIpLimit: 120,
      sourceLimits: { 'brawlhalla-v0': 180 },
    })

    const client = { kind: 'api-client', clientId: randomUUID(), requestLimitPerWindow: 3 } as const
    const busier = { kind: 'api-client', clientId: randomUUID(), requestLimitPerWindow: 5 } as const

    for (let request = 0; request < 3; request++) {
      expect(await admission.admitActorOnce(client)).toEqual({ outcome: 'admitted' })
    }

    expect(await admission.admitActorOnce(client)).toMatchObject({
      outcome: 'rate-limited',
      retryAfterSeconds: expect.any(Number),
    })

    for (let request = 0; request < 5; request++) {
      expect(await admission.admitActorOnce(busier)).toEqual({ outcome: 'admitted' })
    }

    expect(await admission.admitActorOnce(busier)).toMatchObject({ outcome: 'rate-limited' })
  })

  test('a replay api client with a budget that is not a whole number above zero is refused outright', async () => {
    const admission = createPostgresRequestAdmission(database, {
      authenticatedIpLimit: 120,
      sourceLimits: { 'brawlhalla-v0': 180 },
    })

    const client = { kind: 'api-client', clientId: randomUUID(), requestLimitPerWindow: 0 } as const

    await expect(admission.admitActorOnce(client)).rejects.toThrow('api-client requestLimitPerWindow')
  })

  test('removes actor reservations after their reconciliation retention period', async () => {
    const admission = createPostgresRequestAdmission(database, {
      authenticatedIpLimit: 120,
      sourceLimits: { 'brawlhalla-v0': 180 },
      actorReservationRetentionSeconds: 1,
    })

    const reservationKey = `expired-actor:${randomUUID()}`
    const control = postgres(connectionString, { max: 1 })

    try {
      await admission.admitActor({ kind: 'verified-anonymous', ip: '203.0.113.201' }, reservationKey)

      await control`
        UPDATE request_admission.actor_reservations
        SET admitted_at = clock_timestamp() - interval '2 seconds'
        WHERE reservation_key = ${reservationKey}
      `

      await admission.admitActorOnce({ kind: 'desktop', ip: '203.0.113.202' })
      expect(await admission.hasActorReservation(reservationKey)).toBe(false)
    } finally {
      await control.end()
    }
  })

  test('reconciles actor-admitted work after a crash before activation', async () => {
    const operations = createTestQueue({ database })

    const admission = createPostgresRequestAdmission(database, {
      authenticatedIpLimit: 120,
      sourceLimits: { 'brawlhalla-v0': 180 },
    })

    const key = `activation-crash:${randomUUID()}`

    const reserved = await playerRefreshes().reserveInteractivePlayerRefresh({
      dedupeKey: key,
      operationKey: key,
      brawlhallaId: 42,
      staleSections: ['ranked'],
      provenance: { source: 'integration-test' },
      reservationTtlSeconds: 0,
    })

    if (reserved.outcome !== 'reserved') {
      throw new Error('Expected interactive reservation')
    }

    expect(
      await admission.admitActor({ kind: 'verified-anonymous', ip: '203.0.113.89' }, reserved.operationId),
    ).toEqual({ outcome: 'admitted' })

    expect(await reconcileInteractiveAdmissions(operations, admission)).toBe(1)
    expect((await operations.inspect(reserved.operationId)).operation.status).toBe('pending')
    expect(await readActorUnits()).toBe(1)
  })

  test('leaves actor-admitted work with a live reservation to its request', async () => {
    const operations = createTestQueue({ database })

    const admission = createPostgresRequestAdmission(database, {
      authenticatedIpLimit: 120,
      sourceLimits: { 'brawlhalla-v0': 180 },
    })

    const key = `activation-live:${randomUUID()}`

    const reserved = await playerRefreshes().reserveInteractivePlayerRefresh({
      dedupeKey: key,
      operationKey: key,
      brawlhallaId: 43,
      staleSections: ['ranked'],
      provenance: { source: 'integration-test' },
      reservationTtlSeconds: 30,
    })

    if (reserved.outcome !== 'reserved') {
      throw new Error('Expected interactive reservation')
    }

    expect(
      await admission.admitActor({ kind: 'verified-anonymous', ip: '203.0.113.90' }, reserved.operationId),
    ).toEqual({ outcome: 'admitted' })

    expect(await reconcileInteractiveAdmissions(operations, admission)).toBe(0)
    expect((await operations.inspect(reserved.operationId)).operation.status).toBe('awaiting_admission')

    expect(
      await playerRefreshes().activateInteractivePlayerRefresh(reserved.operationId, reserved.reservationToken),
    ).toBe('transitioned')
  })

  test('deduplicates actor charging by stable operation reservation', async () => {
    const admission = createPostgresRequestAdmission(database, {
      authenticatedIpLimit: 120,
      sourceLimits: { 'brawlhalla-v0': 180 },
    })

    const reservationKey = `operation:${randomUUID()}`

    const results = await Promise.all(
      Array.from({ length: 20 }, () =>
        admission.admitActor({ kind: 'verified-anonymous', ip: '203.0.113.88' }, reservationKey),
      ),
    )

    expect(results.every(({ outcome }) => outcome === 'admitted')).toBe(true)
    expect(await readActorUnits()).toBe(1)
    expect(await admission.hasActorReservation(reservationKey)).toBe(true)
  })

  test('serializes distinct source reservations against one global rolling limit', async () => {
    const admission = createPostgresRequestAdmission(database, {
      authenticatedIpLimit: 120,
      sourceLimits: { 'brawlhalla-v0': 3 },
    })

    const results = await Promise.all(
      Array.from({ length: 12 }, () =>
        admission.admitSource({ domain: 'brawlhalla-v0', reservationKey: randomUUID(), units: 1 }),
      ),
    )

    expect(results.filter(({ outcome }) => outcome === 'admitted')).toHaveLength(3)
    expect(results.filter(({ outcome }) => outcome === 'rate-limited')).toHaveLength(9)
  })

  test('preserves distributed background headroom for on-demand source calls', async () => {
    const admission = createPostgresRequestAdmission(database, {
      authenticatedIpLimit: 120,
      sourceLimits: { 'brawlhalla-v0': 3, 'brawlhalla-v1': 1 },
      sourceBackgroundHeadroom: { 'brawlhalla-v0': 1, 'brawlhalla-v1': 1 },
    })

    for (let call = 0; call < 2; call++) {
      expect(
        await admission.admitSource({
          domain: 'brawlhalla-v0',
          reservationKey: randomUUID(),
          units: 1,
          caller: 'background',
        }),
      ).toMatchObject({ outcome: 'admitted' })
    }

    expect(
      await admission.admitSource({
        domain: 'brawlhalla-v0',
        reservationKey: randomUUID(),
        units: 1,
        caller: 'background',
      }),
    ).toMatchObject({ outcome: 'rate-limited' })

    expect(
      await admission.admitSource({
        domain: 'brawlhalla-v0',
        reservationKey: randomUUID(),
        units: 1,
        caller: 'on-demand',
      }),
    ).toMatchObject({ outcome: 'admitted' })

    expect(
      await admission.admitSource({
        domain: 'brawlhalla-v1',
        reservationKey: randomUUID(),
        units: 1,
        caller: 'background',
      }),
    ).toMatchObject({ outcome: 'rate-limited' })

    expect(
      await admission.admitSource({
        domain: 'brawlhalla-v1',
        reservationKey: randomUUID(),
        units: 1,
        caller: 'on-demand',
      }),
    ).toMatchObject({ outcome: 'admitted' })
  })

  test('keeps no headroom for a source left out of it', async () => {
    const admission = createPostgresRequestAdmission(database, {
      authenticatedIpLimit: 120,
      sourceLimits: { 'brawlhalla-v0': 3, brawltools: 2 },
      sourceWindowSeconds: { brawltools: 60 },
      sourceBackgroundHeadroom: { 'brawlhalla-v0': 3 },
    })

    const backgroundCall = (domain: 'brawlhalla-v0' | 'brawltools') =>
      admission.admitSource({ domain, reservationKey: randomUUID(), units: 1, caller: 'background' })

    // a headroom as large as the limit leaves background work nothing, but only on the source it was set for
    expect(await backgroundCall('brawlhalla-v0')).toMatchObject({ outcome: 'rate-limited' })
    expect(await backgroundCall('brawltools')).toMatchObject({ outcome: 'admitted' })
    expect(await backgroundCall('brawltools')).toMatchObject({ outcome: 'admitted' })
    expect(await backgroundCall('brawltools')).toMatchObject({ outcome: 'rate-limited' })
  })

  test('rejects a negative headroom', () => {
    const create = () =>
      createPostgresRequestAdmission(database, {
        authenticatedIpLimit: 120,
        sourceLimits: { brawltools: 2 },
        sourceBackgroundHeadroom: { brawltools: -1 },
      })

    expect(create).toThrow('brawltools background headroom must be a non-negative integer')
  })

  test('paces source calls globally across admission instances', async () => {
    const options = {
      authenticatedIpLimit: 120,
      sourceLimits: { 'brawlhalla-v0': 180 },
      minimumSourceSpacingMs: 75,
    }

    const first = createPostgresRequestAdmission(database, options)
    const second = createPostgresRequestAdmission(database, options)

    const firstKey = randomUUID()
    const secondKey = randomUUID()

    await first.admitSource({ domain: 'brawlhalla-v0', reservationKey: firstKey, units: 1 })
    await second.admitSource({ domain: 'brawlhalla-v0', reservationKey: secondKey, units: 1 })

    // spacing holds between the admission times the database records; a stopwatch started when the first call returns
    // misses the rest of its transaction, which on a busy runner eats most of the gap
    const [spacing] = await database.sql<Array<{ gap_ms: number }>>`
      SELECT extract(epoch FROM max(admitted_at) - min(admitted_at)) * 1000 AS gap_ms
      FROM request_admission.source_reservations
      WHERE domain = 'brawlhalla-v0' AND reservation_key IN (${firstKey}, ${secondKey})
    `

    expect(Number(spacing?.gap_ms)).toBeGreaterThanOrEqual(75)
  })

  test('uses independent rolling windows for each source', async () => {
    const admission = createPostgresRequestAdmission(database, {
      authenticatedIpLimit: 120,
      sourceLimits: { 'brawlhalla-v0': 1, 'brawlhalla-v1': 1 },
      sourceWindowSeconds: { 'brawlhalla-v1': 1 },
      windowSeconds: 60,
    })

    await admission.admitSource({ domain: 'brawlhalla-v0', reservationKey: randomUUID(), units: 1 })
    await admission.admitSource({ domain: 'brawlhalla-v1', reservationKey: randomUUID(), units: 1 })
    await Bun.sleep(1_100)

    expect((await admission.inspectCurrentUsage()).domains).toEqual([
      { domain: 'brawlhalla-v0', used: 1, limit: 1 },
      { domain: 'brawlhalla-v1', used: 0, limit: 1 },
    ])

    expect(
      await admission.admitSource({ domain: 'brawlhalla-v0', reservationKey: randomUUID(), units: 1 }),
    ).toMatchObject({ outcome: 'rate-limited' })

    expect(
      await admission.admitSource({ domain: 'brawlhalla-v1', reservationKey: randomUUID(), units: 1 }),
    ).toMatchObject({ outcome: 'admitted' })
  })

  test('admits brawltools calls against a limit of its own', async () => {
    const admission = createPostgresRequestAdmission(database, {
      authenticatedIpLimit: 120,
      sourceLimits: { 'brawlhalla-v0': 1, brawltools: 2 },
      sourceWindowSeconds: { brawltools: 60 },
    })

    for (let call = 0; call < 2; call++) {
      expect(
        await admission.admitSource({ domain: 'brawltools', reservationKey: randomUUID(), units: 1 }),
      ).toMatchObject({ outcome: 'admitted' })
    }

    expect(await admission.admitSource({ domain: 'brawltools', reservationKey: randomUUID(), units: 1 })).toMatchObject(
      { outcome: 'rate-limited' },
    )

    expect(
      await admission.admitSource({ domain: 'brawlhalla-v0', reservationKey: randomUUID(), units: 1 }),
    ).toMatchObject({ outcome: 'admitted' })

    expect((await admission.inspectCurrentUsage()).domains).toContainEqual({
      domain: 'brawltools',
      used: 2,
      limit: 2,
    })
  })

  test('keeps source reservations inside a rolling window across an aligned boundary and restart', async () => {
    let delayed = false

    const options = {
      authenticatedIpLimit: 120,
      sourceLimits: { 'brawlhalla-v0': 1 },
      windowSeconds: 1,
      afterWindowCaptured: async () => {
        if (delayed) {
          return
        }

        delayed = true
        await Bun.sleep(1_100)
      },
    }

    // the admitting process restarts below, so it gets a client of its own to close and reopen
    const firstClient = openTestClient(database.connectionString)
    const first = createPostgresRequestAdmission(firstClient, options)

    expect(await first.admitSource({ domain: 'brawlhalla-v0', reservationKey: randomUUID(), units: 1 })).toMatchObject({
      outcome: 'admitted',
    })

    await firstClient.close()

    const restartedClient = openTestClient(database.connectionString)
    const restarted = createPostgresRequestAdmission(restartedClient, options)

    const afterRestart = await restarted.admitSource({
      domain: 'brawlhalla-v0',
      reservationKey: randomUUID(),
      units: 1,
    })

    await restartedClient.close()

    expect(afterRestart).toMatchObject({ outcome: 'rate-limited', retryAfterSeconds: 1 })
  })

  test('shares provider backoff across admission instances', async () => {
    const first = createPostgresRequestAdmission(database, {
      authenticatedIpLimit: 120,
      sourceLimits: { 'brawlhalla-v0': 180 },
    })

    const second = createPostgresRequestAdmission(database, {
      authenticatedIpLimit: 120,
      sourceLimits: { 'brawlhalla-v0': 180 },
    })

    await first.pauseSource('brawlhalla-v0', 30)

    expect(await second.admitSource({ domain: 'brawlhalla-v0', reservationKey: randomUUID(), units: 1 })).toMatchObject(
      { outcome: 'rate-limited', retryAfterSeconds: expect.any(Number) },
    )
  })

  test('reports when a source pause ends, and nothing once it has passed', async () => {
    const admission = createPostgresRequestAdmission(database, {
      authenticatedIpLimit: 120,
      sourceLimits: { 'brawlhalla-v0': 180, 'brawlhalla-v1': 1800 },
    })

    expect(await admission.sourcePausedUntil('brawlhalla-v0')).toBeNull()

    await admission.pauseSource('brawlhalla-v0', 60)

    const pausedUntil = await admission.sourcePausedUntil('brawlhalla-v0')

    expect(pausedUntil?.getTime()).toBeGreaterThan(Date.now() + 50_000)
    expect(await admission.sourcePausedUntil('brawlhalla-v1')).toBeNull()

    await database.sql`
      UPDATE request_admission.source_backoffs SET paused_until = clock_timestamp() - interval '1 second'
    `

    expect(await admission.sourcePausedUntil('brawlhalla-v0')).toBeNull()
  })

  test('uses one database timestamp when a transaction crosses a window boundary', async () => {
    let delayed = false
    let capturedAt: Date | undefined

    const admission = createPostgresRequestAdmission(database, {
      authenticatedIpLimit: 120,
      sourceLimits: { 'brawlhalla-v0': 180 },
      windowSeconds: 1,
      afterWindowCaptured: async (databaseNow) => {
        capturedAt = databaseNow
        if (delayed) {
          return
        }

        delayed = true
        await Bun.sleep(1_100)
      },
    })

    expect(await admission.admitActor({ kind: 'verified-anonymous', ip: '203.0.113.99' }, randomUUID())).toEqual({
      outcome: 'admitted',
    })

    const control = postgres(connectionString, { max: 1 })

    try {
      const [window] = await control<Array<{ window_started_at: Date }>>`
        SELECT window_started_at FROM request_admission.actor_windows
        WHERE domain = 'anonymous-refresh'
      `

      if (!capturedAt) {
        throw new Error('Expected captured database time')
      }

      expect(window.window_started_at.getTime()).toBe(Math.floor(capturedAt.getTime() / 1_000) * 1_000)
      expect(Date.now() - capturedAt.getTime()).toBeGreaterThanOrEqual(1_000)
    } finally {
      await control.end()
    }
  })

  test('expires abandoned admission reservations before allowing replacement work', async () => {
    const operations = createTestQueue({ database })
    const dedupeKey = `expired:${randomUUID()}`

    const first = await playerRefreshes().reserveInteractivePlayerRefresh({
      dedupeKey,
      operationKey: dedupeKey,
      brawlhallaId: 77,
      staleSections: ['ranked'],
      provenance: { source: 'integration-test' },
      reservationTtlSeconds: 30,
    })

    expect(first.outcome).toBe('reserved')
    const control = postgres(connectionString, { max: 1 })

    try {
      await control`
        UPDATE queue.operations SET reservation_expires_at = clock_timestamp() - interval '1 second'
        WHERE id = ${first.operationId}
      `
    } finally {
      await control.end()
    }

    const replacement = await playerRefreshes().reserveInteractivePlayerRefresh({
      dedupeKey,
      operationKey: dedupeKey,
      brawlhallaId: 77,
      staleSections: ['ranked'],
      provenance: { source: 'integration-test' },
      reservationTtlSeconds: 30,
    })

    expect(replacement).toMatchObject({ outcome: 'reserved' })
    expect(replacement.operationId).not.toBe(first.operationId)
    expect((await operations.inspect(first.operationId)).operation.status).toBe('dead_letter')
  })

  test('admits every actual upstream call made inside one section', async () => {
    const operations = createTestQueue({ database })

    const admission = createPostgresRequestAdmission(database, {
      authenticatedIpLimit: 120,
      sourceLimits: { 'brawlhalla-v0': 180, 'brawlhalla-v1': 180 },
    })

    const key = `multi-call:${randomUUID()}`

    const reserved = await playerRefreshes().reserveInteractivePlayerRefresh({
      dedupeKey: key,
      operationKey: key,
      brawlhallaId: 42,
      staleSections: ['ranked'],
      provenance: { source: 'integration-test' },
      reservationTtlSeconds: 30,
    })

    if (reserved.outcome !== 'reserved') {
      throw new Error('Expected interactive reservation')
    }

    await playerRefreshes().activateInteractivePlayerRefresh(reserved.operationId, reserved.reservationToken)

    expect(
      await runOneWithJobs(operations, 'multi-call-worker', {
        leaseMs: 1_000,
        retryDelayMs: 0,
        admission: testAdmission,
        sourceAdmission: admission,
        jobs: [
          createScriptedPlayerRefreshJob(async (_lease, _section, admitSourceCall) => {
            await admitSourceCall('brawlhalla-v1')
            await admitSourceCall('brawlhalla-v1')
          }),
        ],
      }),
    ).toBe(true)

    expect((await admission.inspectCurrentUsage()).domains).toEqual([
      { domain: 'brawlhalla-v0', used: 0, limit: 180 },
      { domain: 'brawlhalla-v1', used: 2, limit: 180 },
    ])

    expect((await operations.inspect(reserved.operationId)).operation.status).toBe('succeeded')
  })

  test('dispatches proof, interactive, and leaderboard kinds through one fair claimant', async () => {
    const operations = createTestQueue({ database })

    const admission = createPostgresRequestAdmission(database, {
      authenticatedIpLimit: 120,
      sourceLimits: { 'brawlhalla-v0': 180, 'brawlhalla-v1': 180 },
    })

    const proof = await operations.accept({
      job: proofTestContract,
      dedupeKey: `dispatch-proof:${randomUUID()}`,
      operationKey: `dispatch-proof:${randomUUID()}`,
      workClass: 'interactive',
      payload: { value: 'proof' },
      provenance: { source: 'integration-test' },
    })

    const reserved = await playerRefreshes().reserveInteractivePlayerRefresh({
      dedupeKey: `dispatch-interactive:${randomUUID()}`,
      operationKey: `dispatch-interactive:${randomUUID()}`,
      brawlhallaId: 42,
      staleSections: ['ranked'],
      provenance: { source: 'integration-test' },
      reservationTtlSeconds: 30,
    })

    if (reserved.outcome !== 'reserved') {
      throw new Error('Expected interactive reservation')
    }

    await playerRefreshes().activateInteractivePlayerRefresh(reserved.operationId, reserved.reservationToken)

    const leaderboard = await operations.accept({
      job: leaderboardCollectionContract('leaderboard-1v1'),
      dedupeKey: `dispatch-leaderboard:${randomUUID()}`,
      operationKey: `dispatch-leaderboard:${randomUUID()}`,
      workClass: 'leaderboard',
      payload: { pageDepth: 1, intervalMs: 60_000 },
      provenance: { source: 'integration-test' },
    })

    const options = {
      jobs: [
        createProofJob(createPostgresAccounts(database).proofEffects),
        createScriptedPlayerRefreshJob(),
        createLeaderboardTestJob('leaderboard-1v1', {
          sourceAdmission: admission,
          source: {
            async fetchPage({ mode, region }: Parameters<LeaderboardPageSource['fetchPage']>[0]) {
              if (mode !== '1v1') {
                throw new Error('Expected 1v1 dispatch')
              }

              return {
                rankings: [
                  {
                    identity: {
                      type: 'one-vs-one-player' as const,
                      player: { id: 1, username: `${region} Player` },
                    },
                    rating: 2_000,
                    best_rating: 2_100,
                    rank: 1,
                    wins: 20,
                    losses: 10,
                    region,
                    tier: 'Diamond',
                  },
                ],
                totalPages: 1,
              }
            },
          },
          publication: {
            async readLatestRegionalBoards() {
              return new Map()
            },
            async publishRegion() {
              return 'published' as const
            },
            async publishGeneration() {
              return 'published' as const
            },
            async recordCollectionFailure() {
              return 'recorded' as const
            },
          },
        }),
      ],
      leaseMs: 1_000,
      retryDelayMs: 0,
      admission: testAdmission,
      sourceAdmission: admission,
    }

    expect(await runOneWithJobs(operations, 'dispatch-worker', options)).toBe(true)
    expect(await runOneWithJobs(operations, 'dispatch-worker', options)).toBe(true)
    expect(await runOneWithJobs(operations, 'dispatch-worker', options)).toBe(true)
    expect((await operations.inspect(proof.operationId)).operation.status).toBe('succeeded')
    expect((await operations.inspect(reserved.operationId)).operation.status).toBe('succeeded')
    expect((await operations.inspect(leaderboard.operationId)).operation.status).toBe('succeeded')
  })

  test('continuously renews an interactive section beyond its initial lease', async () => {
    const operations = createTestQueue({ database })
    const competing = createTestQueue({ database })

    const admission = createPostgresRequestAdmission(database, {
      authenticatedIpLimit: 120,
      sourceLimits: { 'brawlhalla-v0': 180 },
    })

    const reserved = await playerRefreshes().reserveInteractivePlayerRefresh({
      dedupeKey: `renew-interactive:${randomUUID()}`,
      operationKey: `renew-interactive:${randomUUID()}`,
      brawlhallaId: 42,
      staleSections: ['ranked'],
      provenance: { source: 'integration-test' },
      reservationTtlSeconds: 30,
    })

    if (reserved.outcome !== 'reserved') {
      throw new Error('Expected interactive reservation')
    }

    await playerRefreshes().activateInteractivePlayerRefresh(reserved.operationId, reserved.reservationToken)
    let sectionStarted: (() => void) | undefined

    const started = new Promise<void>((resolve) => {
      sectionStarted = resolve
    })

    const executing = runOneWithJobs(operations, 'renew-interactive-worker', {
      // wide margins: a 40 ms renewal cadence on a 200 ms lease missed renewals on loaded CI runners, so the lease
      // expired mid-section and completion was rejected. the section still outlives the initial lease
      leaseMs: 1_000,
      renewEveryMs: 100,
      retryDelayMs: 0,
      admission: testAdmission,
      sourceAdmission: admission,
      jobs: [
        createScriptedPlayerRefreshJob(async () => {
          sectionStarted?.()
          await Bun.sleep(1_750)
        }),
      ],
    })

    await started
    await Bun.sleep(1_200)

    expect(
      await competing.claim('competing-interactive-worker', 1_000, testAdmission, 'interactive-player-refresh'),
    ).toBeNull()

    expect(await executing).toBe(true)
    expect((await operations.inspect(reserved.operationId)).operation.status).toBe('succeeded')
  })

  test('charges every repeated upstream attempt after lease loss', async () => {
    const operations = createTestQueue({ database })

    const admission = createPostgresRequestAdmission(database, {
      authenticatedIpLimit: 120,
      sourceLimits: { 'brawlhalla-v0': 180 },
    })

    const key = `source-retry:${randomUUID()}`

    const reserved = await playerRefreshes().reserveInteractivePlayerRefresh({
      dedupeKey: key,
      operationKey: key,
      brawlhallaId: 42,
      staleSections: ['ranked'],
      provenance: { source: 'integration-test' },
      reservationTtlSeconds: 30,
    })

    if (reserved.outcome !== 'reserved') {
      throw new Error('Expected interactive reservation')
    }

    await playerRefreshes().activateInteractivePlayerRefresh(reserved.operationId, reserved.reservationToken)
    const first = await operations.claim('source-worker-a', 1_000, testAdmission, 'interactive-player-refresh')

    if (first?.kind !== 'interactive-player-refresh') {
      throw new Error('Expected first interactive lease')
    }

    expect(
      await admission.admitSource({
        domain: 'brawlhalla-v0',
        reservationKey: `${first.operationId}:ranked:${first.attemptNumber}`,
        units: 1,
      }),
    ).toMatchObject({ outcome: 'admitted', deduplicated: false })

    const control = postgres(connectionString, { max: 1 })

    try {
      await control`
        UPDATE queue.operations
        SET lease_expires_at = clock_timestamp() - interval '1 second'
        WHERE id = ${first.operationId}
      `
    } finally {
      await control.end()
    }

    const retry = await operations.claim('source-worker-b', 1_000, testAdmission, 'interactive-player-refresh')

    if (retry?.kind !== 'interactive-player-refresh') {
      throw new Error('Expected retry interactive lease')
    }

    expect(
      await admission.admitSource({
        domain: 'brawlhalla-v0',
        reservationKey: `${retry.operationId}:ranked:${retry.attemptNumber}`,
        units: 1,
      }),
    ).toMatchObject({ outcome: 'admitted', deduplicated: false })

    expect((await admission.inspectCurrentUsage()).domains).toEqual([{ domain: 'brawlhalla-v0', used: 2, limit: 180 }])
  })

  test('charges replay source calls while preserving the original effect identity', async () => {
    const operations = createTestQueue({ database })

    const admission = createPostgresRequestAdmission(database, {
      authenticatedIpLimit: 120,
      sourceLimits: { 'brawlhalla-v1': 180 },
    })

    const key = `source-replay:${randomUUID()}`

    const reserved = await playerRefreshes().reserveInteractivePlayerRefresh({
      dedupeKey: key,
      operationKey: key,
      brawlhallaId: 42,
      staleSections: ['ranked'],
      provenance: { source: 'integration-test' },
      reservationTtlSeconds: 30,
    })

    if (reserved.outcome !== 'reserved') {
      throw new Error('Expected interactive reservation')
    }

    await playerRefreshes().activateInteractivePlayerRefresh(reserved.operationId, reserved.reservationToken)

    const original = await operations.claim(
      'source-replay-original',
      1_000,
      testAdmission,
      'interactive-player-refresh',
    )

    if (original?.kind !== 'interactive-player-refresh') {
      throw new Error('Expected original lease')
    }

    expect(
      await admission.admitSource({
        domain: 'brawlhalla-v1',
        reservationKey: `${original.operationId}:ranked:${original.attemptNumber}:0`,
        units: 1,
      }),
    ).toMatchObject({ outcome: 'admitted', deduplicated: false })

    await operations.fail(original, { code: 'operator_repairable', message: 'repairable', retryable: false }, 0)

    const replay = await createTestDeadLetters(database).replayDeadLetter({
      operationId: original.operationId,
      actorId: 'operator:integration',
      reason: 'upstream repaired',
    })

    if (replay.outcome !== 'replayed') {
      throw new Error('Expected replay')
    }

    expect(
      await runOneWithJobs(operations, 'source-replay-successor', {
        leaseMs: 1_000,
        retryDelayMs: 0,
        admission: testAdmission,
        sourceAdmission: admission,
        jobs: [
          createScriptedPlayerRefreshJob(async (lease, _section, admitSourceCall) => {
            expect(lease.effectOperationId).toBe(original.effectOperationId)
            expect(lease.operationId).toBe(replay.replayOperationId)
            await admitSourceCall('brawlhalla-v1')
          }),
        ],
      }),
    ).toBe(true)

    expect((await admission.inspectCurrentUsage()).domains).toEqual([{ domain: 'brawlhalla-v1', used: 2, limit: 180 }])
  })

  test('never oversubscribes a source window and isolates domains', async () => {
    const admission = createPostgresRequestAdmission(database, {
      authenticatedIpLimit: 120,
      sourceLimits: { 'brawlhalla-v0': 5, 'brawlhalla-v1': 2 },
    })

    const v0 = await Promise.all(
      Array.from({ length: 20 }, (_, index) =>
        admission.admitSource({ domain: 'brawlhalla-v0', reservationKey: `v0:${randomUUID()}:${index}`, units: 1 }),
      ),
    )

    expect(v0.filter(({ outcome }) => outcome === 'admitted')).toHaveLength(5)
    expect(v0.filter(({ outcome }) => outcome === 'rate-limited')).toHaveLength(15)

    expect(
      await admission.admitSource({ domain: 'brawlhalla-v1', reservationKey: randomUUID(), units: 2 }),
    ).toMatchObject({ outcome: 'admitted' })

    const duplicate = await admission.admitSource({
      domain: 'brawlhalla-v1',
      reservationKey: 'same-source-reservation',
      units: 2,
    })

    const duplicateAgain = await admission.admitSource({
      domain: 'brawlhalla-v1',
      reservationKey: 'same-source-reservation',
      units: 2,
    })

    expect(duplicate.outcome).toBe('rate-limited')
    expect(duplicateAgain.outcome).toBe('rate-limited')
  })
})

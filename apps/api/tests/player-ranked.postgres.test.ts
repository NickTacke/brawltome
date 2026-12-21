import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { randomUUID } from 'node:crypto'
import type { Database } from '@brawltome/foundation'
import { createDatabase } from '@brawltome/foundation'
import type { TestDatabase } from '@brawltome/foundation/testing'
import { createTestDatabase, openTestClient } from '@brawltome/foundation/testing'
import {
  createPlayerRefreshReservations,
  createPostgresRankedPlayers,
  playerModule,
  playerNameVerificationContract,
  refreshCanonicalRankedPlayer,
} from '@brawltome/player'
import type { Lease, PostgresRefreshOperations } from '@brawltome/queue'
import { queueModule } from '@brawltome/queue'
import postgres from 'postgres'
import { createTestQueue } from './fixtures/queue'

let database: TestDatabase
let connectionString = ''

const playerRefreshes = (client: Database = database) => createPlayerRefreshReservations(client)

const snapshot = {
  name: 'Canonical Player',
  brawlhalla_id: 91913839,
  rating: 0,
  peak_rating: 782,
  tier: 'Tin 0',
  wins: 0,
  games: 0,
  region: 'US-E',
  global_rank: 0,
  region_rank: 0,
  legends: [],
  '2v2': [
    {
      brawlhalla_id_one: 91913839,
      brawlhalla_id_two: 0,
      rating: 1670,
      peak_rating: 1670,
      tier: 'Gold 5',
      wins: 2,
      games: 2,
      teamname: 'Solo Queue',
      region: 3,
      global_rank: 0,
    },
  ],
}

beforeAll(async () => {
  database = await createTestDatabase({ label: 'player_ranked', modules: [queueModule, playerModule] })
  connectionString = database.connectionString
})

afterAll(async () => {
  await database?.drop()
})

const admission = {
  totalConcurrency: 4,
  interactiveReservation: 2,
  classConcurrency: {
    interactive: 2,
    'primary-monitoring': 2,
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

async function claimRankedOperation(operations: PostgresRefreshOperations, brawlhallaId: number) {
  const reserved = await playerRefreshes().reserveInteractivePlayerRefresh({
    dedupeKey: `ranked:${randomUUID()}`,
    operationKey: `ranked:${randomUUID()}`,
    brawlhallaId,
    staleSections: ['ranked'],
    provenance: { source: 'integration-test' },
    reservationTtlSeconds: 30,
  })

  if (reserved.outcome !== 'reserved') {
    throw new Error('Expected a reserved operation')
  }

  await playerRefreshes().activateInteractivePlayerRefresh(reserved.operationId, reserved.reservationToken)
  const lease = await operations.claim('ranked-test-worker', 10_000, admission, 'interactive-player-refresh')

  if (lease?.kind !== 'interactive-player-refresh' || lease.operationId !== reserved.operationId) {
    throw new Error('Expected an interactive lease')
  }

  return lease
}

// a name verification writes the same ranked snapshot, and unlike a second refresh it may run beside one
async function claimNameVerification(operations: PostgresRefreshOperations, brawlhallaId: number) {
  const accepted = await operations.accept({
    job: playerNameVerificationContract,
    dedupeKey: `name-verification:${randomUUID()}`,
    operationKey: `name-verification:${randomUUID()}`,
    workClass: 'maintenance',
    payload: { brawlhallaId, playerName: 'Canonical Player' },
    provenance: { source: 'integration-test' },
  })

  const lease = await operations.claim('name-test-worker', 10_000, admission, 'player-name-verification')

  if (lease?.operationId !== accepted.operationId) {
    throw new Error('Expected the name verification lease')
  }

  return lease
}

async function expireLease(operationId: string) {
  const control = postgres(connectionString, { max: 1 })

  try {
    await control`
      UPDATE queue.operations
      SET lease_expires_at = clock_timestamp() - interval '1 second'
      WHERE id = ${operationId}
    `
  } finally {
    await control.end()
  }
}

function effectFor(lease: Lease<unknown>) {
  return {
    operationId: lease.operationId,
    effectOperationId: lease.effectOperationId,
    leaseOwner: lease.leaseOwner,
    leaseToken: lease.leaseToken,
    effectCreatedAt: lease.effectCreatedAt,
    section: 'ranked' as const,
  }
}

const source = (payload: unknown) => ({
  getRanked: async (_id: number, options: { onAttempt(): void }) => {
    options.onAttempt()

    return payload
  },
})

describe('Players-owned canonical ranked state', () => {
  test('persists measured zero and keeps Solo Queue separate through a fenced interactive operation', async () => {
    const players = createPostgresRankedPlayers(database)
    const operations = createTestQueue({ database })
    const lease = await claimRankedOperation(operations, 91913839)

    expect(await operations.beginInteractiveSection(lease, 'ranked')).toBe('execute')

    await refreshCanonicalRankedPlayer(players, source(snapshot), 91913839, { caller: 'on-demand' }, effectFor(lease))
    expect(await operations.commitInteractiveSection(lease, 'ranked')).toBe('transitioned')
    expect(await operations.complete(lease)).toBe('transitioned')

    expect(await players.referenceById(91913839)).toEqual({
      brawlhallaId: 91913839,
      name: 'Canonical Player',
      observedAt: expect.any(Date),
      bestLegendNameKey: null,
      legacyRating: null,
    })

    const profile = await players.byId(91913839)

    expect(profile?.snapshot).toMatchObject({
      oneVsOne: { rating: 0, games: 0, globalRank: null },
      rankedLegends: [],
      fixedTeams: [],
      soloQueue: [{ rating: 1670, games: 2, region: 'EU' }],
      ratingHistory: [],
    })

    expect(profile?.checkedAt).toBeInstanceOf(Date)
    expect(profile?.lastSuccessAt).toEqual(profile?.checkedAt)
  })

  test('falls back to the career main legend without holding a connection while it asks', async () => {
    const brawlhallaId = 91913850
    const writer = createPostgresRankedPlayers(database)
    const operations = createTestQueue({ database })
    const lease = await claimRankedOperation(operations, brawlhallaId)
    const refreshed = { ...snapshot, brawlhalla_id: brawlhallaId, '2v2': [] }

    await refreshCanonicalRankedPlayer(
      writer,
      source(refreshed),
      brawlhallaId,
      { caller: 'on-demand' },
      effectFor(lease),
    )

    // one connection: a career lookup made inside the profile's transaction would wait for it forever
    const oneConnection = createDatabase(connectionString, { maxConnections: 1, applicationName: 'brawltome-test' })

    const reader = createPostgresRankedPlayers(oneConnection, {
      resolveCareerMainLegend: async () => {
        await oneConnection.sql`SELECT 1`

        return { legendId: 3, legendNameKey: 'bodvar' }
      },
    })

    try {
      const profile = await reader.byId(brawlhallaId)

      expect(profile?.snapshot?.mainLegend).toEqual({ legendId: 3, legendNameKey: 'bodvar', source: 'career' })
    } finally {
      await oneConnection.close()
    }
  })

  test('publishes ranked facts without inventing identity when V0 omits the player name', async () => {
    const brawlhallaId = 91913948
    const players = createPostgresRankedPlayers(database)
    const operations = createTestQueue({ database })
    const lease = await claimRankedOperation(operations, brawlhallaId)

    expect(
      await refreshCanonicalRankedPlayer(
        players,
        source({ ...snapshot, brawlhalla_id: brawlhallaId, name: '', rating: 1700, '2v2': [] }),
        brawlhallaId,
        { caller: 'on-demand' },
        effectFor(lease),
      ),
    ).toBe('applied')

    expect(await players.byId(brawlhallaId)).toMatchObject({
      snapshot: { oneVsOne: { rating: 1700 } },
    })

    expect(await players.referenceById(brawlhallaId)).toBeNull()
    expect(await operations.commitInteractiveSection(lease, 'ranked')).toBe('transitioned')
    expect(await operations.complete(lease)).toBe('transitioned')
  })

  test('preserves an imported identity when V0 ranked omits the player name', async () => {
    const brawlhallaId = 91913849
    const control = postgres(connectionString, { max: 1 })
    const players = createPostgresRankedPlayers(database)
    const operations = createTestQueue({ database })

    try {
      await control`
        INSERT INTO players.legacy_discovery_profiles
          (brawlhalla_id, player_name, view_count, observed_at, archive_checksum)
        VALUES (${brawlhallaId}, 'Imported Identity', 0, clock_timestamp(), ${'a'.repeat(64)})
      `

      const lease = await claimRankedOperation(operations, brawlhallaId)

      expect(await operations.beginInteractiveSection(lease, 'ranked')).toBe('execute')

      await refreshCanonicalRankedPlayer(
        players,
        source({ ...snapshot, brawlhalla_id: brawlhallaId, name: '', '2v2': [] }),
        brawlhallaId,
        { caller: 'on-demand' },
        effectFor(lease),
      )

      expect(await operations.commitInteractiveSection(lease, 'ranked')).toBe('transitioned')
      expect(await operations.complete(lease)).toBe('transitioned')
      expect(await players.referenceById(brawlhallaId)).toMatchObject({ name: 'Imported Identity' })
    } finally {
      await control.end()
    }
  })

  test('reconciles a crash after the atomic ranked effect without dead-lettering or reapplying', async () => {
    const brawlhallaId = 91913841
    const players = createPostgresRankedPlayers(database)
    const operations = createTestQueue({ database })
    const lease = await claimRankedOperation(operations, brawlhallaId)

    await refreshCanonicalRankedPlayer(
      players,
      source({ ...snapshot, brawlhalla_id: brawlhallaId, '2v2': [] }),
      brawlhallaId,
      { caller: 'on-demand' },
      effectFor(lease),
    )

    expect(await operations.beginInteractiveSection(lease, 'ranked')).toBe('already-applied')

    await expireLease(lease.operationId)
    expect(await operations.claim('recovery-worker', 10_000, admission)).toBeNull()
    expect((await operations.inspect(lease.operationId)).operation.status).toBe('succeeded')

    expect(await players.referenceById(brawlhallaId)).toEqual({
      brawlhallaId,
      name: 'Canonical Player',
      observedAt: expect.any(Date),
      bestLegendNameKey: null,
      legacyRating: null,
    })
  })

  test('preserves last success on malformed attempts, then authoritatively applies empty arrays on retry', async () => {
    const brawlhallaId = 91913840
    const players = createPostgresRankedPlayers(database)
    const operations = createTestQueue({ database })

    const populated = {
      ...snapshot,
      brawlhalla_id: brawlhallaId,
      name: 'History Player',
      rating: 1600,
      peak_rating: 1650,
      tier: 'Gold 4',
      wins: 5,
      games: 10,
      legends: [
        {
          legend_id: 3,
          legend_name_key: 'bodvar',
          rating: 1600,
          peak_rating: 1650,
          tier: 'Gold 4',
          wins: 5,
          games: 10,
        },
      ],
      '2v2': [
        {
          brawlhalla_id_one: brawlhallaId,
          brawlhalla_id_two: 42,
          rating: 1500,
          peak_rating: 1510,
          tier: 'Gold 1',
          wins: 4,
          games: 9,
          teamname: 'History Player + Partner',
          region: 2,
          global_rank: 0,
        },
      ],
    }

    const firstLease = await claimRankedOperation(operations, brawlhallaId)

    await refreshCanonicalRankedPlayer(
      players,
      source(populated),
      brawlhallaId,
      { caller: 'on-demand' },
      effectFor(firstLease),
    )

    await operations.commitInteractiveSection(firstLease, 'ranked')
    await operations.complete(firstLease)
    const first = await players.byId(brawlhallaId)

    if (!first?.lastSuccessAt) {
      throw new Error('Expected an initial success')
    }

    await Bun.sleep(5)
    const retryLease = await claimRankedOperation(operations, brawlhallaId)

    await expect(
      refreshCanonicalRankedPlayer(
        players,
        source({ ...populated, legends: undefined }),
        brawlhallaId,
        { caller: 'on-demand' },
        effectFor(retryLease),
      ),
    ).rejects.toThrow('ranked.legends must be an array')

    const afterFailure = await players.byId(brawlhallaId)

    expect(afterFailure?.lastSuccessAt).toEqual(first.lastSuccessAt)
    expect(afterFailure?.checkedAt.getTime()).toBeGreaterThan(first.checkedAt.getTime())
    expect(afterFailure?.snapshot?.rankedLegends).toHaveLength(1)
    expect(await operations.beginInteractiveSection(retryLease, 'ranked')).toBe('execute')

    await refreshCanonicalRankedPlayer(
      players,
      source({
        ...populated,
        rating: 1601,
        games: 11,
        legends: [],
        '2v2': [],
      }),
      brawlhallaId,
      { caller: 'on-demand' },
      effectFor(retryLease),
    )

    await operations.commitInteractiveSection(retryLease, 'ranked')
    await operations.complete(retryLease)

    const applied = await players.byId(brawlhallaId)

    expect(applied?.snapshot).toMatchObject({
      rankedLegends: [],
      fixedTeams: [],
      soloQueue: [],
      ratingHistory: [
        { rating: 1601, games: 11 },
        { rating: 1600, games: 10 },
      ],
      observedRatingDirection: {
        direction: 'up',
        ratingChange: 1,
        observationCount: 2,
        fromObservedAt: expect.any(Date),
        toObservedAt: expect.any(Date),
      },
    })
  })

  test('reads back every canonical ranked field, and a newer V0 refresh replaces them', async () => {
    const brawlhallaId = 91913843
    const partnerId = 42
    const players = createPostgresRankedPlayers(database)
    const operations = createTestQueue({ database })
    const canonicalLease = await claimRankedOperation(operations, brawlhallaId)

    await refreshCanonicalRankedPlayer(
      players,
      source({
        ...snapshot,
        brawlhalla_id: brawlhallaId,
        name: 'Ranked Player',
        rating: 1600,
        peak_rating: 1650,
        tier: 'Gold 4',
        wins: 5,
        games: 10,
        global_rank: 900,
        region_rank: 90,
        legends: [
          {
            legend_id: 3,
            legend_name_key: 'bodvar',
            rating: 1590,
            peak_rating: 1640,
            tier: 'Gold 4',
            wins: 4,
            games: 9,
          },
        ],
        '2v2': [
          {
            brawlhalla_id_one: brawlhallaId,
            brawlhalla_id_two: partnerId,
            rating: 1500,
            peak_rating: 1510,
            tier: 'Gold 1',
            wins: 4,
            games: 9,
            teamname: 'Canonical Team',
            region: 2,
            global_rank: 77,
          },
          {
            brawlhalla_id_one: brawlhallaId,
            brawlhalla_id_two: 43,
            rating: 1450,
            peak_rating: 1490,
            tier: 'Silver 5',
            wins: 3,
            games: 8,
            teamname: 'Omitted Canonical Team',
            region: 3,
            global_rank: 88,
          },
          {
            ...snapshot['2v2'][0],
            brawlhalla_id_one: brawlhallaId,
          },
        ],
      }),
      brawlhallaId,
      { caller: 'on-demand' },
      effectFor(canonicalLease),
    )

    await operations.commitInteractiveSection(canonicalLease, 'ranked')
    await operations.complete(canonicalLease)
    const canonical = await players.byId(brawlhallaId)

    expect(canonical?.snapshot).toMatchObject({
      oneVsOne: {
        rating: 1600,
        peakRating: 1650,
        wins: 5,
        games: 10,
        tier: 'Gold 4',
        region: 'US-E',
        globalRank: 900,
        regionRank: 90,
      },
      rankedLegends: [{ legendId: 3, tier: 'Gold 4', games: 9 }],
      fixedTeams: [
        {
          brawlhallaIdOne: brawlhallaId,
          brawlhallaIdTwo: partnerId,
          teamName: 'Canonical Team',
          rating: 1500,
          peakRating: 1510,
          wins: 4,
          games: 9,
          tier: 'Gold 1',
          region: 'US-E',
          globalRank: 77,
        },
        {
          brawlhallaIdOne: brawlhallaId,
          brawlhallaIdTwo: 43,
          teamName: 'Omitted Canonical Team',
          rating: 1450,
          peakRating: 1490,
          wins: 3,
          games: 8,
          tier: 'Silver 5',
          region: 'EU',
          globalRank: 88,
        },
      ],
      soloQueue: [{ rating: 1670, games: 2, region: 'EU' }],
      ratingHistory: [{ rating: 1600, games: 10, tier: 'Gold 4' }],
    })

    const newerCanonicalLease = await claimRankedOperation(operations, brawlhallaId)

    await refreshCanonicalRankedPlayer(
      players,
      source({
        ...snapshot,
        brawlhalla_id: brawlhallaId,
        name: 'Ranked Player',
        rating: 1800,
        peak_rating: 1820,
        tier: 'Platinum 1',
        wins: 9,
        games: 15,
        legends: [],
        '2v2': [
          {
            brawlhalla_id_one: brawlhallaId,
            brawlhalla_id_two: partnerId,
            rating: 1600,
            peak_rating: 1610,
            tier: 'Platinum 1',
            wins: 8,
            games: 14,
            teamname: 'Canonical Team',
            region: 2,
            global_rank: 70,
          },
        ],
      }),
      brawlhallaId,
      { caller: 'on-demand' },
      effectFor(newerCanonicalLease),
    )

    await operations.commitInteractiveSection(newerCanonicalLease, 'ranked')
    await operations.complete(newerCanonicalLease)

    expect(await players.byId(brawlhallaId)).toMatchObject({
      snapshot: {
        oneVsOne: { rating: 1800, peakRating: 1820, tier: 'Platinum 1', wins: 9, games: 15 },
        fixedTeams: [{ rating: 1600, peakRating: 1610, wins: 8, games: 14, tier: 'Platinum 1' }],
        ratingHistory: [
          { rating: 1800, games: 15, tier: 'Platinum 1' },
          { rating: 1600, games: 10, tier: 'Gold 4' },
        ],
      },
    })
  })

  test('rejects a delayed older V0 completion and a replay without rewriting canonical state or history', async () => {
    const brawlhallaId = 91913847
    const players = createPostgresRankedPlayers(database)
    const operations = createTestQueue({ database })
    const older = await claimNameVerification(operations, brawlhallaId)

    await Bun.sleep(2)
    const newer = await claimRankedOperation(operations, brawlhallaId)
    let releaseOlder!: () => void
    let markOlderStarted!: () => void

    const olderStarted = new Promise<void>((resolve) => {
      markOlderStarted = resolve
    })

    const olderBlocked = new Promise<void>((resolve) => {
      releaseOlder = resolve
    })

    const olderRun = refreshCanonicalRankedPlayer(
      players,
      {
        getRanked: async (_id: number, options: { onAttempt(): void }) => {
          options.onAttempt()
          markOlderStarted()
          await olderBlocked

          return {
            ...snapshot,
            brawlhalla_id: brawlhallaId,
            name: 'Stale V0',
            rating: 1500,
            games: 10,
            '2v2': [],
          }
        },
      },
      brawlhallaId,
      { caller: 'on-demand' },
      effectFor(older),
    )

    await olderStarted

    expect(
      await refreshCanonicalRankedPlayer(
        players,
        source({
          ...snapshot,
          brawlhalla_id: brawlhallaId,
          name: 'Newer V0',
          rating: 1700,
          games: 12,
          '2v2': [],
        }),
        brawlhallaId,
        { caller: 'on-demand' },
        effectFor(newer),
      ),
    ).toBe('applied')

    releaseOlder()
    expect(await olderRun).toBe('stale')

    // a restarted worker replays the newer refresh through a client of its own
    const restartedClient = openTestClient(connectionString)
    const restartedPlayers = createPostgresRankedPlayers(restartedClient)

    try {
      expect(
        await refreshCanonicalRankedPlayer(
          restartedPlayers,
          source({ ...snapshot, brawlhalla_id: brawlhallaId, rating: 999, games: 99, '2v2': [] }),
          brawlhallaId,
          { caller: 'on-demand' },
          effectFor(newer),
        ),
      ).toBe('already-applied')

      expect(await restartedPlayers.byId(brawlhallaId)).toMatchObject({
        snapshot: { oneVsOne: { rating: 1700, games: 12 }, ratingHistory: [{ rating: 1700, games: 12 }] },
      })
    } finally {
      await restartedClient.close()
    }

    for (const lease of [older, newer]) {
      await operations.complete(lease)
    }
  })

  test('rejects canonical writes from an expired ranked lease', async () => {
    const brawlhallaId = 91913842
    const players = createPostgresRankedPlayers(database)
    const operations = createTestQueue({ database })

    const reserved = await playerRefreshes().reserveInteractivePlayerRefresh({
      dedupeKey: `ranked:${randomUUID()}`,
      operationKey: `ranked:${randomUUID()}`,
      brawlhallaId,
      staleSections: ['ranked'],
      provenance: { source: 'integration-test' },
      reservationTtlSeconds: 30,
    })

    if (reserved.outcome !== 'reserved') {
      throw new Error('Expected a reserved operation')
    }

    await playerRefreshes().activateInteractivePlayerRefresh(reserved.operationId, reserved.reservationToken)
    const lease = await operations.claim('expired-ranked-worker', 10_000, admission)

    if (lease?.kind !== 'interactive-player-refresh') {
      throw new Error('Expected an interactive lease')
    }

    await expireLease(lease.operationId)

    await expect(
      refreshCanonicalRankedPlayer(
        players,
        source({ ...snapshot, brawlhalla_id: brawlhallaId, '2v2': [] }),
        brawlhallaId,
        { caller: 'on-demand' },
        effectFor(lease),
      ),
    ).rejects.toThrow('lease lost')

    expect(await players.byId(brawlhallaId)).toBeNull()
  })
})

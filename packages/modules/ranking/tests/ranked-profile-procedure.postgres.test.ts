import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { randomUUID } from 'node:crypto'
import type { TestDatabase } from '@brawltome/foundation/testing'
import { createTestDatabase, silentLogger } from '@brawltome/foundation/testing'
import { playerModule } from '@brawltome/player'
import { queueModule } from '@brawltome/queue'
import { call } from '@orpc/server'
import { createRankingProcedures } from '../api/procedures'
import { rankingModule } from '../index'

const internalCaller = { context: { isInternalCaller: true } }
const outsideCaller = { context: { isInternalCaller: false } }
const observedAt = '2026-11-01T12:30:00.000Z'
const nextPublicationAt = '2026-11-01T12:45:00.000Z'

const valhallanPlayerId = 401
const diamondPlayerId = 402
const unknownPlayerId = 999_999

let database: TestDatabase

async function insertDiamondPlayer(brawlhallaId: number) {
  await database.sql`
    INSERT INTO players.ranked_profiles
      (brawlhalla_id, player_name, checked_at, last_success_at, region, rating, peak_rating, tier, wins, games)
    VALUES
      (${brawlhallaId}, 'Diamond Player', ${observedAt}, ${observedAt}, 'EU', 2800, 2850, 'Diamond', 40, 90)
  `
}

async function publishValhallanBoard(brawlhallaId: number) {
  const sql = database.sql
  const generationId = randomUUID()
  const snapshotId = randomUUID()
  const provenance = { source: 'brawlhalla-v1-ranked-leaderboard', contractVersion: 2, pageDepth: 1 }

  await sql`
    INSERT INTO rankings.generations
      (id, operation_id, operation_key, mode, observed_at, schedule_window_at,
       expected_next_publication_at, page_depth, source, source_contract_version, finalized, provenance)
    VALUES (${generationId}, ${randomUUID()}, 'ranked-profile-test', '1v1', ${observedAt}, ${observedAt},
      ${nextPublicationAt}, 1, 'brawlhalla-v1-ranked-leaderboard', 2, false, ${sql.json(provenance)})
  `

  await sql`
    INSERT INTO rankings.snapshots (id, generation_id, mode, scope, row_count)
    VALUES (${snapshotId}, ${generationId}, '1v1', 'all', 1)
  `

  await sql`
    INSERT INTO rankings.snapshot_rows
      (snapshot_id, mode, ordinal, standing, source_rank, identity_kind, player_one_id, player_one_name,
       region, rating, peak_rating, wins, losses, tier)
    VALUES (${snapshotId}, '1v1', 1, 1, 1, 'one-vs-one-player', ${brawlhallaId}, 'Diamond Player',
      'EU', 2800, 2850, 40, 50, 'Valhallan')
  `

  await sql`UPDATE rankings.generations SET finalized = true WHERE id = ${generationId}`
}

function procedures() {
  return createRankingProcedures({ database, logger: silentLogger })
}

beforeAll(async () => {
  database = await createTestDatabase({
    label: 'ranked_profile_procedure',
    modules: [queueModule, playerModule, rankingModule],
  })

  await insertDiamondPlayer(valhallanPlayerId)
  await insertDiamondPlayer(diamondPlayerId)
  await publishValhallanBoard(valhallanPlayerId)
}, 20_000)

afterAll(async () => {
  await database?.drop()
})

describe('rankedById', () => {
  test('shows Valhallan for a Diamond player the official board lists as Valhallan', async () => {
    const profile = await call(procedures().rankedById, { id: valhallanPlayerId }, internalCaller)

    expect(profile?.brawlhallaId).toBe(valhallanPlayerId)
    expect(profile?.snapshot?.oneVsOne).toMatchObject({ rating: 2800, tier: 'Valhallan' })
  })

  test('keeps Diamond for a player on no Valhallan board', async () => {
    const profile = await call(procedures().rankedById, { id: diamondPlayerId }, internalCaller)

    expect(profile?.snapshot?.oneVsOne).toMatchObject({ rating: 2800, tier: 'Diamond' })
  })

  test('keeps the stored tier and reports it when the boards cannot be read', async () => {
    const failures: string[] = []
    const logger = { error: (event: string) => failures.push(event) }

    await database.sql`ALTER TABLE rankings.snapshot_rows RENAME TO snapshot_rows_unreadable`

    try {
      const profile = await call(
        createRankingProcedures({ database, logger }).rankedById,
        { id: valhallanPlayerId },
        internalCaller,
      )

      expect(profile?.snapshot?.oneVsOne).toMatchObject({ rating: 2800, tier: 'Diamond' })
      expect(failures).toEqual(['ranking.valhallan_evidence.read_failed'])
    } finally {
      await database.sql`ALTER TABLE rankings.snapshot_rows_unreadable RENAME TO snapshot_rows`
    }
  })

  test('returns null for a player nothing ranked is stored about', async () => {
    expect(await call(procedures().rankedById, { id: unknownPlayerId }, internalCaller)).toBeNull()
  })

  test('rejects callers from outside', () => {
    expect(call(procedures().rankedById, { id: valhallanPlayerId }, outsideCaller)).rejects.toThrow()
  })
})

import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { apiKeysTestModules } from '@brawltome/api-keys/testing'
import type { Migration } from '@brawltome/foundation'
import { migratePostgres, orderMigrations } from '@brawltome/foundation/migrations'
import type { TestDatabase } from '@brawltome/foundation/testing'
import { createTestDatabase } from '@brawltome/foundation/testing'
import { playerModule } from '../index'
import { dropForeignLegacyReading } from '../migrations/0027-drop-foreign-legacy-reading'

const dropOrdinal = playerModule.migrations.indexOf(dropForeignLegacyReading)

const playerBeforeTheDrop = { ...playerModule, migrations: playerModule.migrations.slice(0, dropOrdinal) }

let database: TestDatabase

function storedGames() {
  return database.sql`
    SELECT brawlhalla_id AS player, games FROM players.ranked_rating_history ORDER BY brawlhalla_id, recorded_at
  `
}

beforeAll(async () => {
  database = await createTestDatabase({
    label: 'player_foreign_reading',
    modules: [...apiKeysTestModules, playerBeforeTheDrop],
  })

  await database.sql`
    INSERT INTO players.ranked_profiles
      (brawlhalla_id, player_name, checked_at, last_success_at, region, rating, peak_rating, tier, wins, games)
    SELECT id, 'Player', now(), now(), 'EU', 1737, 1829, 'Platinum 1', 9, 22
    FROM generate_series(116798009, 116798010) id
  `

  await database.sql`
    INSERT INTO players.ranked_rating_history
      (brawlhalla_id, rating, peak_rating, tier, wins, games, recorded_at, history_source, legacy_source_key,
       source_order)
    VALUES
      (116798009, 1855, 2067, 'Diamond', 146, 296, '2026-03-15T08:38:33Z', 'v2-legacy', '467', 467),
      (116798009, 4032, 4068, 'Valhallan', 4328, 5212, '2026-03-16T17:26:19Z', 'v2-legacy', '8627', 8627),
      (116798009, 1840, 2067, 'Diamond', 146, 297, '2026-03-17T09:52:55Z', 'v2-legacy', '3054', 3054),
      (116798009, 4032, 4068, 'Valhallan', 4328, 5212, '2026-03-18T17:26:19Z', 'v2-legacy', '8629', 8629),
      (116798010, 4032, 4068, 'Valhallan', 4328, 5212, '2026-03-16T17:26:19Z', 'v2-legacy', '8628', 8628)
  `

  const throughTheDrop: readonly Migration[] = [
    ...apiKeysTestModules.flatMap((module): readonly Migration[] => module.migrations),
    ...playerModule.migrations.slice(0, dropOrdinal + 1),
  ]

  await migratePostgres(database.connectionString, orderMigrations(throughTheDrop))
}, 20_000)

afterAll(async () => {
  await database?.drop()
}, 20_000)

describe('players 0027 drops the reading of somebody else', () => {
  test('and no other', async () => {
    expect([...(await storedGames())]).toEqual([
      { player: 116798009, games: 296 },
      { player: 116798009, games: 297 },
      { player: 116798009, games: 5212 },
      { player: 116798010, games: 5212 },
    ])
  })

  test('and imported history still can’t be changed', async () => {
    const remove = database.sql`DELETE FROM players.ranked_rating_history WHERE legacy_source_key = '467'`

    expect(remove.execute()).rejects.toThrow('Imported V2 rating history is immutable')
  })
})

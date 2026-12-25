import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import type { TestDatabase } from '@brawltome/foundation/testing'
import { createTestDatabase } from '@brawltome/foundation/testing'
import postgres from 'postgres'
import { createPostgresPlayerFreshness } from '../index'
import { insertCareer, insertRanked } from './fixtures/profiles'
import { playerTestModules } from './test-modules'

let database: TestDatabase
let connectionString = ''

beforeAll(async () => {
  database = await createTestDatabase({ label: 'player_freshness', modules: playerTestModules })
  connectionString = database.connectionString
}, 20_000)

afterAll(async () => {
  await database?.drop()
})

describe('Player freshness', () => {
  test('reports the older full V0 refresh and null when a section never came from V0', async () => {
    const control = postgres(connectionString, { max: 1 })
    const freshness = createPostgresPlayerFreshness(database)

    try {
      await insertRanked(control, 1, 'Name', '2026-10-07T10:00:00Z')
      await insertCareer(control, 1, 'Name', '2026-10-07T08:00:00Z')
      await insertRanked(control, 2, 'Name', '2026-10-07T10:00:00Z')
      await insertCareer(control, 2, 'Name', '2026-10-07T10:00:00Z', 'legacy-v2')
      await insertRanked(control, 3, 'Name', '2026-10-07T10:00:00Z')

      expect(await freshness.lastRefreshedById([1, 2, 3, 4, 1])).toEqual(
        new Map([
          [1, new Date('2026-10-07T08:00:00Z')],
          [2, null],
          [3, null],
          [4, null],
        ]),
      )

      expect(await freshness.lastRefreshedById([])).toEqual(new Map())

      await control`
        INSERT INTO players.leaderboard_ranked_observations
          (brawlhalla_id, region, rating, peak_rating, tier, wins, games, observed_at)
        VALUES (1, 'EU', 2000, 2100, 'Diamond', 1, 2, '2026-10-07T12:00:00Z')
      `

      expect(await freshness.lastPlayedById([1, 2])).toEqual(new Map([[1, new Date('2026-10-07T12:00:00Z')]]))
      expect(await freshness.lastPlayedById([])).toEqual(new Map())
    } finally {
      await control.end()
    }
  })
})

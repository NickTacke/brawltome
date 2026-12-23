import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import type { TestDatabase } from '@brawltome/foundation/testing'
import { createTestDatabase } from '@brawltome/foundation/testing'
import { queueModule } from '@brawltome/queue'
import { createSeasonRatingsReader } from '../db/ladder/season-ratings-reader'
import { playerModule } from '../index'

// a wednesday, so the season starts that day at 14:00 UTC
const beforeTheReset = '2026-06-24T13:00:00.000Z'
// the ladder still serves last season's standings for a while then
const duringTheReset = '2026-06-24T14:55:00.000Z'
const afterTheReset = '2026-06-24T16:00:00.000Z'

let database: TestDatabase

async function insertProfile(brawlhallaId: number, mainLegend: string | null) {
  await database.sql`
    INSERT INTO players.ranked_profiles (
      brawlhalla_id, player_name, checked_at, last_success_at, region, rating, peak_rating, tier, wins, games,
      ranked_main_legend_id, ranked_main_legend_name_key
    )
    VALUES (
      ${brawlhallaId}, 'Player', ${afterTheReset}, ${afterTheReset}, 'EU', 1500, 1500, 'Gold 1', 1, 2,
      ${mainLegend === null ? null : 3}, ${mainLegend}
    )
  `
}

async function insertStanding(brawlhallaId: number, rating: number, observedAt: string) {
  await database.sql`
    INSERT INTO players.leaderboard_ranked_observations
      (brawlhalla_id, region, rating, peak_rating, tier, wins, games, observed_at)
    VALUES (${brawlhallaId}, 'EU', ${rating}, ${rating}, 'Platinum 2', 5, 10, ${observedAt})
  `
}

// legends are listed as name key and xp
async function insertCareer(brawlhallaId: number, legends: Array<[nameKey: string, xp: number]>) {
  await database.sql`
    INSERT INTO players.career_profiles (brawlhalla_id, checked_at) VALUES (${brawlhallaId}, ${afterTheReset})
  `

  for (const [index, [nameKey, xp]] of legends.entries()) {
    await database.sql`
      INSERT INTO players.career_legends (
        brawlhalla_id, ordinal, legend_id, legend_name_key, xp, level, xp_percentage, games, wins, match_time,
        kos, falls, suicides, team_kos, damage_dealt, damage_taken, damage_unarmed, ko_unarmed,
        damage_thrown_item, ko_thrown_item, damage_gadgets, ko_gadgets, damage_weapon_one, ko_weapon_one,
        time_held_weapon_one, damage_weapon_two, ko_weapon_two, time_held_weapon_two
      )
      VALUES (
        ${brawlhallaId}, ${index}, ${index + 1}, ${nameKey}, ${xp}, 1, 0, 1, 1, 1,
        0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0
      )
    `
  }
}

// thirty players whose game counts fell on one day, which is how a season start is found
async function insertReset() {
  for (let brawlhallaId = 1000; brawlhallaId < 1030; brawlhallaId += 1) {
    await insertProfile(brawlhallaId, null)
  }

  await database.sql`
    INSERT INTO players.ranked_rating_history (brawlhalla_id, rating, peak_rating, tier, wins, games, recorded_at)
    SELECT id, 1500, 1500, 'Gold 1', 1, games, recorded_at::timestamptz
    FROM generate_series(1000, 1029) id,
         (VALUES (40, ${beforeTheReset}), (2, ${afterTheReset})) AS points (games, recorded_at)
  `
}

beforeAll(async () => {
  database = await createTestDatabase({ label: 'player_season_ratings', modules: [queueModule, playerModule] })

  await insertProfile(1, 'bodvar')
  await insertStanding(1, 1800, afterTheReset)
  await insertStanding(2, 1700, afterTheReset)
  await insertStanding(3, 1900, beforeTheReset)
  await insertStanding(4, 1600, afterTheReset)
  await insertStanding(5, 2522, duringTheReset)

  const career: Array<[string, number]> = [
    ['cassidy', 100],
    ['orion', 900],
  ]

  await insertCareer(1, career)
  await insertCareer(4, career)
}, 30_000)

afterAll(async () => {
  await database?.drop()
}, 20_000)

describe('createSeasonRatingsReader', () => {
  test('reads nothing until a season start is known, then the asked players seen since the ladder was reset', async () => {
    expect(await createSeasonRatingsReader(database)([1, 2, 3])).toEqual([])

    await insertReset()

    const ratings = await createSeasonRatingsReader(database)([1, 2, 3, 5])

    expect(ratings.toSorted((a, b) => a.brawlhallaId - b.brawlhallaId)).toEqual([
      { brawlhallaId: 1, rating: 1800, tier: 'Platinum 2', mainLegend: 'bodvar' },
      { brawlhallaId: 2, rating: 1700, tier: 'Platinum 2', mainLegend: null },
    ])
  })

  test('takes the career legend with the most xp for a player without a ranked one', async () => {
    const [rating] = await createSeasonRatingsReader(database)([4])

    expect(rating?.mainLegend).toBe('orion')
  })
})

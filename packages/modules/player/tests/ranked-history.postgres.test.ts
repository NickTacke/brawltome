import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import type { TestDatabase } from '@brawltome/foundation/testing'
import { createTestDatabase } from '@brawltome/foundation/testing'
import postgres from 'postgres'
import { createPostgresLeaderboardRanked, createPostgresRankedPlayers } from '../index'
import { playerTestModules } from './test-modules'

let database: TestDatabase
let connectionString = ''

beforeAll(async () => {
  database = await createTestDatabase({
    label: 'player_ranked_history',
    modules: playerTestModules,
  })

  connectionString = database.connectionString
}, 20_000)

afterAll(async () => {
  await database?.drop()
})

describe('ranked rating history', () => {
  test('returns imported V2 history after newer V0 points with the right source labels', async () => {
    const control = postgres(connectionString, { max: 1 })
    const ranked = createPostgresRankedPlayers(database)

    try {
      await control`
        INSERT INTO players.ranked_profiles
          (brawlhalla_id, player_name, checked_at, last_success_at, region, rating, peak_rating, tier, wins, games)
        VALUES (42, 'Fresh V0', '2026-08-03T00:00:00Z', '2026-08-03T00:00:00Z', 'US-E', 1900, 1950, 'Diamond', 60, 110)
      `

      await control`
        INSERT INTO players.ranked_rating_history
          (brawlhalla_id, rating, peak_rating, tier, wins, games, recorded_at, history_source, legacy_source_key,
           source_order)
        VALUES
          (42, 1700, 1750, NULL, 40, 80, '2026-07-01T00:00:00Z', 'v2-legacy', 'player:42:3', 3),
          (42, 1600, 1650, NULL, 30, 60, '2026-06-01T00:00:00Z', 'v2-legacy', 'player:42:2', 2),
          (42, 1500, 1550, NULL, 20, 40, '2026-05-01T00:00:00Z', 'v2-legacy', 'player:42:1', 1)
      `

      await control`
        INSERT INTO players.ranked_rating_history
          (brawlhalla_id, rating, peak_rating, tier, wins, games, recorded_at)
        VALUES (42, 1900, 1950, 'Diamond', 60, 110, '2026-08-03T00:00:00Z')
      `

      const profile = await ranked.byId(42)

      expect(profile?.snapshot?.oneVsOne.rating).toBe(1900)

      expect(profile?.snapshot?.ratingHistory.map(({ rating, source }) => ({ rating, source }))).toEqual([
        { rating: 1900, source: 'v0-player-snapshot' },
        { rating: 1700, source: 'legacy-v2' },
        { rating: 1600, source: 'legacy-v2' },
        { rating: 1500, source: 'legacy-v2' },
      ])
    } finally {
      await control.end()
    }
  })

  test('keeps every change of a standing on each ladder', async () => {
    const control = postgres(connectionString, { max: 1 })
    const standings = createPostgresLeaderboardRanked(database)

    const values = { region: 'EU', peakRating: 1900, tier: 'Platinum 4', wins: 10 }
    const first = new Date('2026-10-07T12:00:00Z')
    const second = new Date('2026-10-07T13:00:00Z')

    try {
      for (const [observedAt, rating, games] of [
        [first, 1800, 20],
        [second, 1800, 20],
        [second, 1820, 21],
        [first, 1700, 15],
      ] as const) {
        const player = { ...values, brawlhallaId: 60, rating, games }

        await standings.applyLeaderboardRanked({ observedAt, players: [player] })
        await standings.applyLeaderboardSoloQueue({ observedAt, players: [player] })

        await standings.applyLeaderboardTeams({
          observedAt,
          teams: [{ ...values, brawlhallaIdOne: 61, brawlhallaIdTwo: 60, rating, games }],
        })
      }

      const kept = await control`
        SELECT mode, brawlhalla_id_one, brawlhalla_id_two, rating, games, observed_at
        FROM players.standing_history
        WHERE brawlhalla_id_one = 60
        ORDER BY mode, observed_at
      `

      const change = (mode: string, partner: number, rating: number, games: number, observedAt: Date) => ({
        mode,
        brawlhalla_id_one: 60,
        brawlhalla_id_two: partner,
        rating,
        games,
        observed_at: observedAt,
      })

      expect([...kept]).toEqual([
        change('1v1', 0, 1800, 20, first),
        change('1v1', 0, 1820, 21, second),
        change('2v2', 61, 1800, 20, first),
        change('2v2', 61, 1820, 21, second),
        change('solo2v2', 0, 1800, 20, first),
        change('solo2v2', 0, 1820, 21, second),
      ])
    } finally {
      await control.end()
    }
  })

  test('shows ladder points between the refreshes, thinned to one a day past the last week', async () => {
    const control = postgres(connectionString, { max: 1 })
    const ranked = createPostgresRankedPlayers(database)
    const hour = 60 * 60 * 1000
    const now = Date.now()
    const longAgo = Date.parse('2026-02-03T16:00:00Z')

    const addLadderPoint = (at: number, rating: number, games: number, mode = '1v1') => control`
      INSERT INTO players.standing_history
        (observed_at, brawlhalla_id_one, brawlhalla_id_two, rating, peak_rating, wins, games, mode, region, tier)
      VALUES (${new Date(at)}, 70, 0, ${rating}, 2000, 5, ${games}, ${mode}, 'EU', 'Diamond')
    `

    const addRefreshPoint = (at: number, rating: number, games: number) => control`
      INSERT INTO players.ranked_rating_history
        (brawlhalla_id, rating, peak_rating, tier, wins, games, recorded_at)
      VALUES (70, ${rating}, 2000, 'Diamond', 5, ${games}, ${new Date(at)})
    `

    try {
      await control`
        INSERT INTO players.ranked_profiles
          (brawlhalla_id, player_name, checked_at, last_success_at, region, rating, peak_rating, tier, wins, games)
        VALUES (70, 'Grinder', now(), now(), 'EU', 1705, 2000, 'Diamond', 5, 45)
      `

      await addLadderPoint(longAgo - hour, 1500, 10)
      await addLadderPoint(longAgo + hour, 1510, 11)
      await addLadderPoint(longAgo + 19 * hour, 1515, 12)
      // a repeated answer stays out after the ladder point that gives it away is thinned
      await addRefreshPoint(longAgo + 19 * hour + 60_000, 1510, 11)
      await addLadderPoint(longAgo + 20 * hour, 1520, 13)
      await addLadderPoint(now - 5 * hour, 1690, 42)
      await addLadderPoint(now - 4 * hour, 1700, 44)
      // V0 repeated its answer from before the last two games
      await addRefreshPoint(now - 4 * hour + 60_000, 1690, 42)
      await addRefreshPoint(now - 2 * hour, 1705, 45)
      await addLadderPoint(now - hour, 1900, 80, 'solo2v2')

      const history = (await ranked.byId(70))?.snapshot?.ratingHistory

      expect(history?.map(({ rating, games }) => [rating, games])).toEqual([
        [1705, 45],
        [1700, 44],
        [1690, 42],
        [1520, 13],
        [1500, 10],
      ])
    } finally {
      await control.end()
    }
  })

  test('keeps Valhallan from the ladder on the refreshes after it, until the next season', async () => {
    const control = postgres(connectionString, { max: 1 })
    const ranked = createPostgresRankedPlayers(database)

    const addRefreshPoint = (at: string, rating: number, games: number) => control`
      INSERT INTO players.ranked_rating_history
        (brawlhalla_id, rating, peak_rating, tier, wins, games, recorded_at)
      VALUES (80, ${rating}, 2700, 'Diamond', 5, ${games}, ${at})
    `

    try {
      await control`
        INSERT INTO players.ranked_profiles
          (brawlhalla_id, player_name, checked_at, last_success_at, region, rating, peak_rating, tier, wins, games)
        VALUES (80, 'Champion', '2026-12-18T12:00:00Z', '2026-12-18T12:00:00Z', 'EU', 2300, 2300, 'Diamond', 5, 12)
      `

      await control`
        INSERT INTO players.standing_history
          (observed_at, brawlhalla_id_one, brawlhalla_id_two, rating, peak_rating, wins, games, mode, region, tier)
        VALUES ('2026-12-15T12:00:00Z', 80, 0, 2650, 2700, 150, 200, '1v1', 'EU', 'Valhallan')
      `

      await addRefreshPoint('2026-12-14T12:00:00Z', 2640, 198)
      await addRefreshPoint('2026-12-15T13:00:00Z', 2660, 201)
      await addRefreshPoint('2026-12-18T12:00:00Z', 2300, 12)

      const history = (await ranked.byId(80))?.snapshot?.ratingHistory

      expect(history?.map(({ games, tier }) => [games, tier])).toEqual([
        [12, 'Diamond'],
        [201, 'Valhallan'],
        [200, 'Valhallan'],
        [198, 'Diamond'],
      ])
    } finally {
      await control.end()
    }
  })
})

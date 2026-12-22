import { afterAll, afterEach, beforeAll, describe, expect, test } from 'bun:test'
import type { TestDatabase } from '@brawltome/foundation/testing'
import { createTestDatabase } from '@brawltome/foundation/testing'
import { queueModule } from '@brawltome/queue'
import { createLadderDayRecorder, playerModule } from '../index'

const beforeTheReset = '2026-06-20T12:00:00.000Z'
const afterTheReset = '2026-06-25T12:00:00.000Z'

let database: TestDatabase

async function standAt(rating: number, { games = 10, region = 'EU' } = {}) {
  await database.sql`
    INSERT INTO players.leaderboard_ranked_observations
      (brawlhalla_id, region, rating, peak_rating, tier, wins, games, observed_at)
    VALUES (1, ${region}, ${rating}, ${rating}, NULL, 6, ${games}, '2026-07-01T12:00:00.000Z')
    ON CONFLICT (brawlhalla_id) DO UPDATE SET rating = EXCLUDED.rating, games = EXCLUDED.games
  `
}

// thirty players whose game counts fell on one day, which is how a season start is found
async function insertReset() {
  await database.sql`
    INSERT INTO players.ranked_profiles
      (brawlhalla_id, player_name, checked_at, last_success_at, region, rating, peak_rating, tier, wins, games)
    SELECT id, 'Reset Player', ${afterTheReset}, ${afterTheReset}, 'EU', 1500, 1500, 'Gold 1', 1, 2
    FROM generate_series(1000, 1029) id
  `

  await database.sql`
    INSERT INTO players.ranked_rating_history (brawlhalla_id, rating, peak_rating, tier, wins, games, recorded_at)
    SELECT id, 1500, 1500, 'Gold 1', 1, games, recorded_at::timestamptz
    FROM generate_series(1000, 1029) id,
         (VALUES (40, ${beforeTheReset}), (2, ${afterTheReset})) AS points (games, recorded_at)
  `
}

function recordedLadders() {
  return database.sql`
    SELECT day::text, mode, region, season, lowest_rating, rating_step, cardinality(players) AS steps,
           players[141] AS players, games[141] AS games, wins[141] AS wins
    FROM players.ladder_days
    ORDER BY day, mode, region
  `
}

const standingAt1600 = {
  mode: '1v1',
  region: 'EU',
  season: 40,
  lowest_rating: 200,
  rating_step: 10,
  steps: 230,
  players: 1,
  games: 10,
  wins: 6,
}

beforeAll(async () => {
  database = await createTestDatabase({ label: 'player_ladder_days', modules: [queueModule, playerModule] })
}, 30_000)

afterEach(async () => {
  await database.sql`DELETE FROM players.ladder_days`
})

afterAll(async () => {
  await database?.drop()
}, 20_000)

describe('createLadderDayRecorder', () => {
  test('records nothing before a season start is known', async () => {
    await standAt(1600)

    const recorder = createLadderDayRecorder(database, () => Date.parse('2026-07-02T13:00:00.000Z'))

    expect(await recorder.tick()).toBe(0)
    expect(await recordedLadders()).toHaveLength(0)
  })

  describe('in a season', () => {
    beforeAll(insertReset)

    test('records the ladders once a day, in the hour before a season could start', async () => {
      let nowMs = Date.parse('2026-07-02T12:59:59.000Z')
      const recorder = createLadderDayRecorder(database, () => nowMs)

      expect(await recorder.tick()).toBe(0)

      nowMs = Date.parse('2026-07-02T13:00:00.000Z')

      expect(await recorder.tick()).toBe(1)

      // later in the hour, also by a worker that has just started
      await standAt(1650, { games: 12 })

      expect(await recorder.tick()).toBe(0)
      expect(await createLadderDayRecorder(database, () => nowMs).tick()).toBe(0)
      expect(await recordedLadders()).toMatchObject([{ day: '2026-07-02', ...standingAt1600 }])

      // it remembers the day, instead of reading every ladder again on each tick
      await database.sql`DELETE FROM players.ladder_days`
      nowMs = Date.parse('2026-07-02T13:59:59.000Z')

      expect(await recorder.tick()).toBe(0)

      await standAt(1600)
      nowMs = Date.parse('2026-07-03T13:30:00.000Z')

      expect(await recorder.tick()).toBe(1)
      expect(await recordedLadders()).toMatchObject([{ day: '2026-07-03', ...standingAt1600 }])
    })

    test('keeps every mode and region somebody stands on', async () => {
      await database.sql`
        INSERT INTO players.leaderboard_solo_queue_observations
          (brawlhalla_id, region, rating, peak_rating, tier, wins, games, observed_at)
        VALUES (1, 'EU', 1300, 1300, NULL, 6, 10, '2026-07-01T12:00:00.000Z'),
               (2, 'BRZ', 1300, 1300, NULL, 6, 10, '2026-07-01T12:00:00.000Z')
      `

      await createLadderDayRecorder(database, () => Date.parse('2026-07-02T13:00:00.000Z')).tick()

      const ladders = await recordedLadders()

      expect(ladders.map(({ mode, region }) => [mode, region])).toEqual([
        ['1v1', 'EU'],
        ['solo2v2', 'BRZ'],
        ['solo2v2', 'EU'],
      ])

      await database.sql`DELETE FROM players.leaderboard_solo_queue_observations`
    })

    test('skips a day that missed the hour', async () => {
      const recorder = createLadderDayRecorder(database, () => Date.parse('2026-07-02T14:00:00.000Z'))

      expect(await recorder.tick()).toBe(0)
      expect(await recordedLadders()).toHaveLength(0)
    })

    test('tries again a minute after a failure', async () => {
      let nowMs = Date.parse('2026-07-02T13:00:00.000Z')
      const recorder = createLadderDayRecorder(database, () => nowMs)

      await database.sql`ALTER TABLE players.ladder_days RENAME TO ladder_days_away`

      try {
        await expect(recorder.tick()).rejects.toThrow('ladder_days')
        expect(await recorder.tick()).toBe(0)
      } finally {
        await database.sql`ALTER TABLE players.ladder_days_away RENAME TO ladder_days`
      }

      nowMs += 60 * 1000

      expect(await recorder.tick()).toBe(1)
    })
  })
})

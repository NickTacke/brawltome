import { afterAll, afterEach, beforeAll, describe, expect, test } from 'bun:test'
import type { TestDatabase } from '@brawltome/foundation/testing'
import { createTestDatabase } from '@brawltome/foundation/testing'
import { playerModule } from '@brawltome/player'
import { queueModule } from '@brawltome/queue'
import { recordHourlyGames } from '../db/record-hourly-games'
import { createHourlyGamesRecorder, rankingModule } from '../index'
import type { Board, Listed } from './day-board-fixtures'
import { publishBoard } from './day-board-fixtures'

let database: TestDatabase

function scanPlayers(time: string, listed: Listed[], scope: Board['scope'] = 'EU', mode?: Board['mode']) {
  return publishBoard(database, { scope, windowAt: new Date(`2026-12-20T${time}:00.000Z`), listed, mode })
}

// one player on the board, with this many games won so far
function scan(time: string, wins: number, scope?: Board['scope'], mode?: Board['mode']) {
  return scanPlayers(time, [{ id: 1, rating: 2000, wins }], scope, mode)
}

async function recordedHours() {
  const rows = await database.sql<Array<{ region: string; hour: string; games: number; scanned_minutes: number }>>`
    SELECT region, to_char(hour_at AT TIME ZONE 'UTC', 'HH24:MI') AS hour, games, scanned_minutes
    FROM rankings.hourly_games
    ORDER BY region, hour_at
  `

  return rows.map((row) => [row.region, row.hour, row.games, row.scanned_minutes])
}

// what retention does once a scan is a day old
async function forgetScans() {
  await database.sql.begin(async (sql) => {
    await sql`SELECT set_config('rankings.retention_delete', 'on', true)`
    await sql`DELETE FROM rankings.snapshot_rows`
    await sql`DELETE FROM rankings.snapshots`
    await sql`DELETE FROM rankings.generations`
  })
}

beforeAll(async () => {
  database = await createTestDatabase({
    label: 'record_hourly_games',
    modules: [queueModule, playerModule, rankingModule],
  })
}, 30_000)

afterEach(async () => {
  await forgetScans()
  await database.sql`DELETE FROM rankings.hourly_games`
})

afterAll(async () => {
  await database?.drop()
}, 20_000)

describe('recordHourlyGames', () => {
  test('waits for the scan that ends the hour', async () => {
    await scan('12:00', 10)
    await scan('12:45', 14)

    expect(await recordHourlyGames(database.sql)).toBe(0)

    await scan('13:00', 15)

    expect(await recordHourlyGames(database.sql)).toBe(1)
    expect(await recordedHours()).toEqual([['EU', '12:00', 5, 60]])
  })

  test('says how much of the first hour was scanned when that began halfway', async () => {
    await scan('12:15', 10)
    await scan('12:30', 12)
    await scan('13:00', 15)
    await recordHourlyGames(database.sql)

    expect(await recordedHours()).toEqual([['EU', '12:00', 5, 45]])
  })

  test('cuts the hours in utc, whatever zone the session is in', async () => {
    await scan('12:00', 10)
    await scan('13:00', 15)

    await database.sql.begin(async (sql) => {
      await sql`SET LOCAL TIME ZONE 'Asia/Kolkata'`
      await recordHourlyGames(sql)
    })

    expect(await recordedHours()).toEqual([['EU', '12:00', 5, 60]])
  })

  test('adds each new hour once, counting on from the last one', async () => {
    await scan('12:00', 10)
    await scan('13:00', 15)
    await recordHourlyGames(database.sql)

    await scan('14:00', 22)
    await scan('15:00', 23)

    expect(await recordHourlyGames(database.sql)).toBe(2)
    expect(await recordHourlyGames(database.sql)).toBe(0)

    expect(await recordedHours()).toEqual([
      ['EU', '12:00', 5, 60],
      ['EU', '13:00', 7, 60],
      ['EU', '14:00', 1, 60],
    ])
  })

  test('leaves a recorded hour as it is once some of its scans are gone', async () => {
    await scan('12:00', 10)
    await scan('13:00', 15)
    await recordHourlyGames(database.sql)
    await forgetScans()

    await scan('12:45', 14)
    await scan('13:00', 15)
    await scan('14:00', 22)
    await recordHourlyGames(database.sql)

    expect(await recordedHours()).toEqual([
      ['EU', '12:00', 5, 60],
      ['EU', '13:00', 7, 60],
    ])
  })

  test('puts two hours of games in the second when the first was not scanned, and says so', async () => {
    await scan('12:00', 10)
    await scan('13:00', 15)
    await recordHourlyGames(database.sql)

    await scan('15:00', 27)
    await recordHourlyGames(database.sql)

    expect(await recordedHours()).toEqual([
      ['EU', '12:00', 5, 60],
      ['EU', '14:00', 12, 120],
    ])
  })

  test('counts on from the last scan of an hour that ended without one on the hour', async () => {
    await scan('12:00', 10)
    await scan('12:45', 14)
    await scan('13:15', 16)
    await recordHourlyGames(database.sql)

    await scan('14:00', 22)
    await recordHourlyGames(database.sql)

    expect(await recordedHours()).toEqual([
      ['EU', '12:00', 4, 45],
      ['EU', '13:00', 8, 75],
    ])
  })

  test('reads nothing from an empty board', async () => {
    await scan('12:00', 10)
    await scan('13:00', 15)

    await scanPlayers('14:00', [])

    expect(await recordHourlyGames(database.sql)).toBe(1)
  })

  test('counts wins and losses, but no reset and nobody new on the board', async () => {
    await scanPlayers('12:00', [
      { id: 1, rating: 2000, wins: 10, losses: 5 },
      { id: 2, rating: 2000, wins: 80, losses: 5 },
    ])

    await scanPlayers('13:00', [
      { id: 1, rating: 2000, wins: 13, losses: 6 },
      { id: 2, rating: 2000, wins: 3, losses: 5 },
      { id: 3, rating: 2000, wins: 70 },
    ])

    await recordHourlyGames(database.sql)

    expect(await recordedHours()).toEqual([['EU', '12:00', 4, 60]])
  })

  test('counts a player who was off the board only when they came back within two hours', async () => {
    const always: Listed = { id: 1, rating: 2000, wins: 10 }

    await scanPlayers('12:00', [always, { id: 2, rating: 2000, wins: 20 }, { id: 3, rating: 2000, wins: 30 }])
    await scanPlayers('13:00', [always])
    await scanPlayers('14:00', [always, { id: 2, rating: 2000, wins: 24 }])
    await scanPlayers('15:00', [always, { id: 2, rating: 2000, wins: 24 }, { id: 3, rating: 2000, wins: 39 }])
    await recordHourlyGames(database.sql)

    expect(await recordedHours()).toEqual([
      ['EU', '12:00', 0, 60],
      ['EU', '13:00', 4, 60],
      ['EU', '14:00', 0, 60],
    ])
  })

  test('starts over after a longer gap', async () => {
    await scan('12:00', 10)
    await scan('13:00', 15)
    await recordHourlyGames(database.sql)

    await scan('18:00', 60)
    await scan('19:00', 62)
    await recordHourlyGames(database.sql)

    expect(await recordedHours()).toEqual([
      ['EU', '12:00', 5, 60],
      ['EU', '18:00', 2, 60],
    ])
  })

  test('keeps each region on its own clock, and reads no other boards', async () => {
    await scan('12:00', 10)
    await scan('13:00', 15)
    await scan('12:00', 40, 'BRZ')
    await scan('12:30', 41, 'BRZ')
    await scan('12:00', 10, 'all')
    await scan('13:00', 90, 'all')
    await scan('13:00', 10, 'EU', 'solo2v2')
    await scan('14:00', 90, 'EU', 'solo2v2')

    expect(await recordHourlyGames(database.sql)).toBe(1)

    await scan('13:00', 43, 'BRZ')
    await recordHourlyGames(database.sql)

    expect(await recordedHours()).toEqual([
      ['BRZ', '12:00', 3, 60],
      ['EU', '12:00', 5, 60],
    ])
  })
})

describe('createHourlyGamesRecorder', () => {
  test('reads the scans at most once every ten minutes', async () => {
    let nowMs = Date.parse('2026-12-20T13:01:00.000Z')
    const recorder = createHourlyGamesRecorder(database, () => nowMs)

    await scan('12:00', 10)
    await scan('13:00', 15)

    expect(await recorder.tick()).toBe(1)

    await scan('14:00', 22)
    nowMs += 9 * 60 * 1000

    expect(await recorder.tick()).toBe(0)

    nowMs += 60 * 1000

    expect(await recorder.tick()).toBe(1)
  })

  test('tries again a minute after a failure', async () => {
    let nowMs = Date.parse('2026-12-20T13:01:00.000Z')
    const recorder = createHourlyGamesRecorder(database, () => nowMs)

    await scan('12:00', 10)
    await scan('13:00', 15)
    await database.sql`ALTER TABLE rankings.hourly_games RENAME TO hourly_games_away`

    try {
      await expect(recorder.tick()).rejects.toThrow('hourly_games')
      expect(await recorder.tick()).toBe(0)
    } finally {
      await database.sql`ALTER TABLE rankings.hourly_games_away RENAME TO hourly_games`
    }

    nowMs += 60 * 1000

    expect(await recorder.tick()).toBe(1)
  })
})

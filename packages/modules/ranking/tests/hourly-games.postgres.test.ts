import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import type { TestDatabase } from '@brawltome/foundation/testing'
import { createTestDatabase, silentLogger } from '@brawltome/foundation/testing'
import { playerModule } from '@brawltome/player'
import { queueModule } from '@brawltome/queue'
import { call } from '@orpc/server'
import { createRankingProcedures } from '../api/procedures'
import { readHourlyGames } from '../db/hourly-games'
import { rankingModule } from '../index'
import type { Board, Listed } from './day-board-fixtures'
import { hourMs, publishBoard } from './day-board-fixtures'

const internalCaller = { context: { isInternalCaller: true } }
const outsideCaller = { context: { isInternalCaller: false } }

let database: TestDatabase

function publish(scope: Board['scope'], isoTime: string, listed: Listed[], mode?: Board['mode']) {
  return publishBoard(database, { scope, windowAt: new Date(isoTime), listed, mode })
}

function playerWith(id: number, wins: number, losses = 0): Listed {
  return { id, rating: 2000, wins, losses }
}

async function gamesIn(region: string) {
  const regions = await readHourlyGames(database.sql)

  return regions.find((candidate) => candidate.region === region)?.games
}

// the hours that differ from the usual count, as [hour, games]
async function hoursApartFrom(usual: number | null, region: string) {
  const games = await gamesIn(region)

  return games?.flatMap((count, hour) => (count === usual ? [] : [[hour, count]]))
}

function quarterlyTimes(fromIso: string, count: number): string[] {
  return Array.from({ length: count }, (_, step) => new Date(Date.parse(fromIso) + (step * hourMs) / 4).toISOString())
}

function hourlyTimes(fromIso: string, count: number): string[] {
  return Array.from({ length: count }, (_, hour) => new Date(Date.parse(fromIso) + hour * hourMs).toISOString())
}

beforeAll(async () => {
  database = await createTestDatabase({ label: 'hourly_games', modules: [queueModule, playerModule, rankingModule] })

  // four games every hour, on a day that begins and ends within the hour from 12:00. the first scan is a day too old
  await publish('EU', '2026-12-20T11:45:00.000Z', [playerWith(1, 1)])

  for (const [hour, time] of hourlyTimes('2026-12-20T12:30:00.000Z', 25).entries()) {
    await publish('EU', time, [playerWith(1, 100 + 3 * hour, 50 + hour)])
  }

  for (const [hour, time] of hourlyTimes('2026-12-20T12:00:00.000Z', 25).entries()) {
    const isOffTheBoard = hour === 5 || (hour >= 10 && hour <= 14)

    await publish('BRZ', time, [
      playerWith(21, 10),
      // reset after the seventh hour
      playerWith(22, hour < 7 ? 80 : 3, 5),
      // plays two games an hour, also while off the board
      ...(isOffTheBoard ? [] : [playerWith(23, 200 + 2 * hour)]),
      // new on the board, so their games can be from any time
      ...(hour === 20 ? [playerWith(24, 70)] : []),
      // also listed in EU, with other counts
      playerWith(1, 900),
    ])
  }

  // scanned every quarter like production, from 12:15 to 12:00 a day later, with a game more in each quarter of an
  // evening hour. some of the scans came back empty
  let games = 1000

  for (const time of quarterlyTimes('2026-12-20T12:15:00.000Z', 96)) {
    const hour = new Date(Date.parse(time) - 1).getUTCHours()

    games += hour >= 18 ? 2 : 1
    await publish('SA', time, hour === 3 ? [] : [playerWith(51, games)])
  }

  // no scans between 20:00 and 02:00
  for (const [hour, time] of hourlyTimes('2026-12-20T12:00:00.000Z', 25).entries()) {
    if (hour <= 8 || hour >= 14) {
      await publish('AUS', time, [playerWith(41, 10 + 4 * hour)])
    }
  }

  // only scanned for part of the day
  await publish('JPN', '2026-12-21T02:00:00.000Z', [playerWith(61, 10)])
  await publish('JPN', '2026-12-21T12:00:00.000Z', [playerWith(61, 20)])

  // other boards of the same players
  await publish('all', '2026-12-20T13:00:00.000Z', [playerWith(1, 10)])
  await publish('all', '2026-12-21T12:00:00.000Z', [playerWith(1, 900)])
  await publish('EU', '2026-12-21T01:15:00.000Z', [playerWith(1, 10)], 'solo2v2')
  await publish('EU', '2026-12-21T02:15:00.000Z', [playerWith(1, 900)], 'solo2v2')
}, 30_000)

afterAll(async () => {
  await database?.drop()
}, 20_000)

describe('readHourlyGames', () => {
  test('counts wins and losses, also in the hour the day begins and ends in', async () => {
    expect(await hoursApartFrom(4, 'EU')).toEqual([])
  })

  test('reads a day of scans fifteen minutes apart, and says nothing about an hour of empty boards', async () => {
    expect(await hoursApartFrom(4, 'SA')).toEqual([
      [3, null],
      [18, 8],
      [19, 8],
      [20, 8],
      [21, 8],
      [22, 8],
      [23, 8],
    ])
  })

  test('counts a player who was off the board only when they came back within two hours', async () => {
    expect(await hoursApartFrom(2, 'BRZ')).toEqual([
      // off the board from 22:00 to 03:00
      [0, 0],
      [1, 0],
      [2, 0],
      // missed at 17:00, and both hours counted at 18:00
      [16, 0],
      [17, 4],
      [21, 0],
      [22, 0],
      [23, 0],
    ])
  })

  test('says nothing about hours nobody scanned, and puts none of their games in the hour after', async () => {
    expect(await hoursApartFrom(4, 'AUS')).toEqual([
      [0, null],
      [1, null],
      [20, null],
      [21, null],
      [22, null],
      [23, null],
    ])
  })

  test('brings an hour that was only partly scanned to sixty minutes', async () => {
    const quarterLater = '2026-12-21T12:45:00.000Z'

    await publish('SEA', '2026-12-20T13:00:00.000Z', [playerWith(71, 10)])
    await publish('SEA', '2026-12-21T12:00:00.000Z', [playerWith(71, 10)])
    await publish('SEA', quarterLater, [playerWith(71, 19)])

    expect(await hoursApartFrom(null, 'SEA')).toEqual([[12, 12]])
  })

  test('leaves out a region without a day of scans, and reads no other boards', async () => {
    const regions = await readHourlyGames(database.sql)

    expect(regions.map(({ region }) => String(region))).not.toContain('JPN')
    expect(regions.map(({ region }) => String(region))).not.toContain('all')
  })

  test('answers in utc whatever zone the session is in', async () => {
    const expected = await readHourlyGames(database.sql)

    const elsewhere = await database.sql.begin(async (sql) => {
      await sql`SET LOCAL TIME ZONE 'Asia/Kolkata'`

      return readHourlyGames(sql)
    })

    expect(elsewhere).toEqual(expected)
  })
})

describe('ranking.hourlyGames', () => {
  test('answers all 24 hours of each region', async () => {
    const { hourlyGames } = createRankingProcedures({ database, logger: silentLogger })
    const regions = await call(hourlyGames, undefined, internalCaller)

    expect(new Set(regions.map(({ games }) => games.length))).toEqual(new Set([24]))
  })

  test('rejects callers from outside', () => {
    const { hourlyGames } = createRankingProcedures({ database, logger: silentLogger })

    expect(call(hourlyGames, undefined, outsideCaller)).rejects.toThrow()
  })
})

import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import type { TestDatabase } from '@brawltome/foundation/testing'
import { createTestDatabase, silentLogger } from '@brawltome/foundation/testing'
import { playerModule } from '@brawltome/player'
import { queueModule } from '@brawltome/queue'
import { call } from '@orpc/server'
import { createRankingProcedures } from '../api/procedures'
import { dayClimberCount, readDayClimbers } from '../db/day-climbers'
import { leaderboardSourcePageSize } from '../domain/leaderboard-source'
import { rankingModule } from '../index'
import type { Board, Listed } from './day-board-fixtures'
import { hourMs, publishBoard as publishBoardOn } from './day-board-fixtures'

type Region = 'EU' | 'BRZ' | 'AUS' | 'JPN'

const internalCaller = { context: { isInternalCaller: true } }
const outsideCaller = { context: { isInternalCaller: false } }

const newestScan = new Date('2026-12-21T12:00:00.000Z')
const oldestScan = new Date('2026-12-20T12:15:00.000Z')

let database: TestDatabase

function hoursBeforeNewest(hours: number): Date {
  return new Date(newestScan.getTime() - hours * hourMs)
}

function publishBoard(scope: Board['scope'], windowAt: Date, listed: Listed[], mode?: Board['mode']) {
  return publishBoardOn(database, { scope, windowAt, listed, mode })
}

async function climbersIn(region: Region) {
  const regions = await readDayClimbers(database.sql)

  return regions.find((candidate) => candidate.region === region)?.climbers
}

// as long as a full page, so the last row's rating is as low as the board goes
function filledBoard(first: Listed[], lowestRating: number): Listed[] {
  const rest = Array.from({ length: leaderboardSourcePageSize - first.length }, (_, index) => ({
    id: 9000 + index,
    rating: lowestRating + leaderboardSourcePageSize - first.length - index - 1,
    wins: 10,
  }))

  return [...first, ...rest]
}

beforeAll(async () => {
  database = await createTestDatabase({ label: 'day_climbers', modules: [queueModule, playerModule, rankingModule] })

  // too old to count as the last day
  await publishBoard('EU', hoursBeforeNewest(25), [{ id: 1, rating: 1000, wins: 1 }])

  await publishBoard('EU', oldestScan, [
    // listed first and rated far below the rest, on a board that lists its whole region
    { id: 7, rating: 1100, wins: 10 },
    { id: 1, rating: 2000, wins: 20 },
    { id: 2, rating: 1900, wins: 20 },
    { id: 3, rating: 1800, wins: 20 },
    { id: 4, rating: 1700, wins: 20 },
    { id: 5, rating: 1600, wins: 20 },
    { id: 8, rating: 1500, wins: 20 },
  ])

  await publishBoard('EU', hoursBeforeNewest(12), [{ id: 1, rating: 1500, wins: 21 }])

  await publishBoard('EU', newestScan, [
    { id: 7, rating: 1110, wins: 11 },
    { id: 3, rating: 2100, wins: 40 },
    // dropped
    { id: 1, rating: 1950, wins: 20, losses: 14 },
    { id: 2, rating: 1920, wins: 22 },
    // gained rating without a game, and lost games to a reset
    { id: 4, rating: 1850, wins: 20 },
    { id: 5, rating: 1840, wins: 3, losses: 1 },
    // reset too, and has played more games since
    { id: 8, rating: 1820, wins: 5, losses: 40 },
    // was not on the board a day ago
    { id: 6, rating: 1830, wins: 30 },
  ])

  await publishBoard(
    'BRZ',
    oldestScan,
    filledBoard(
      [
        { id: 21, rating: 1200, wins: 10 },
        { id: 22, rating: 1705, wins: 10 },
        { id: 23, rating: 1710, wins: 10 },
      ],
      1700,
    ),
  )

  await publishBoard(
    'BRZ',
    newestScan,
    filledBoard(
      [
        { id: 21, rating: 1900, wins: 40 },
        { id: 22, rating: 1800, wins: 15 },
        { id: 23, rating: 1740, wins: 15 },
      ],
      1750,
    ),
  )

  const crowd = Array.from({ length: dayClimberCount + 2 }, (_, index) => index)

  await publishBoard(
    'AUS',
    oldestScan,
    crowd.map((index) => ({ id: 41 + index, rating: 1500 - index, wins: 10 })),
  )

  await publishBoard(
    'AUS',
    newestScan,
    crowd.map((index) => ({ id: 41 + index, rating: 1600 - index, wins: 15 })),
  )

  // came back empty, so the one before it still counts as the newest
  await publishBoard('AUS', new Date(newestScan.getTime() + hourMs / 4), [])

  // other boards of the same players
  await publishBoard('all', oldestScan, [{ id: 1, rating: 1000, wins: 1 }])
  await publishBoard('all', newestScan, [{ id: 1, rating: 2500, wins: 40 }])
  await publishBoard('EU', oldestScan, [{ id: 1, rating: 1000, wins: 1 }], 'solo2v2')
  await publishBoard('EU', new Date(newestScan.getTime() + hourMs), [{ id: 1, rating: 2500, wins: 40 }], 'solo2v2')

  // only scanned for part of the day
  await publishBoard('JPN', hoursBeforeNewest(10), [{ id: 61, rating: 1500, wins: 10 }])
  await publishBoard('JPN', newestScan, [{ id: 61, rating: 1600, wins: 15 }])
}, 30_000)

afterAll(async () => {
  await database?.drop()
}, 20_000)

describe('readDayClimbers', () => {
  test('compares the newest board with the oldest of the last day, biggest gain first', async () => {
    expect(await climbersIn('EU')).toEqual([
      { brawlhallaId: 3, name: 'Player 3', fromRating: 1800, toRating: 2100, fromPlace: 3, toPlace: 1 },
      { brawlhallaId: 2, name: 'Player 2', fromRating: 1900, toRating: 1920, fromPlace: 2, toPlace: 3 },
      { brawlhallaId: 7, name: 'Player 7', fromRating: 1100, toRating: 1110, fromPlace: 7, toPlace: 8 },
    ])
  })

  test('leaves out a player listed under the lowest rating either board is complete for', async () => {
    const climbers = await climbersIn('BRZ')

    expect(climbers?.map(({ brawlhallaId }) => brawlhallaId)).toEqual([22])
  })

  test('stops at the list length, and equal gains go by place', async () => {
    const climbers = await climbersIn('AUS')

    expect(climbers?.map(({ toPlace }) => toPlace)).toEqual(
      Array.from({ length: dayClimberCount }, (_, index) => index + 1),
    )
  })

  test('reads the 1v1 boards of the regions only', async () => {
    const regions = await readDayClimbers(database.sql)

    expect(regions.map(({ region }) => String(region)).sort()).toEqual(['AUS', 'BRZ', 'EU'])
  })

  test('leaves out a region without a day of scans', async () => {
    expect(await climbersIn('JPN')).toBeUndefined()
  })
})

describe('ranking.dayClimbers', () => {
  beforeAll(async () => {
    await database.sql`
      INSERT INTO players.ranked_profiles
        (brawlhalla_id, player_name, checked_at, last_success_at, region, rating, peak_rating, tier, wins, games,
         ranked_main_legend_id, ranked_main_legend_name_key)
      VALUES (3, 'Renamed', ${newestScan}, ${newestScan}, 'EU', 2100, 2100, 'Diamond', 40, 50, 1, 'diana')
    `
  })

  test('answers with current names, best legends and the times compared', async () => {
    const { dayClimbers } = createRankingProcedures({ database, logger: silentLogger })
    const regions = await call(dayClimbers, undefined, internalCaller)
    const europe = regions.find(({ region }) => region === 'EU')

    expect(europe).toMatchObject({ from: oldestScan.toISOString(), to: newestScan.toISOString() })
    expect(europe?.climbers[0]).toMatchObject({ name: 'Renamed', bestLegendNameKey: 'diana' })
    expect(europe?.climbers[1]).toMatchObject({ name: 'Player 2', bestLegendNameKey: null })
  })

  test('rejects callers from outside', () => {
    const { dayClimbers } = createRankingProcedures({ database, logger: silentLogger })

    expect(call(dayClimbers, undefined, outsideCaller)).rejects.toThrow()
  })
})

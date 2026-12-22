import { afterAll, afterEach, beforeAll, describe, expect, test } from 'bun:test'
import type { TestDatabase } from '@brawltome/foundation/testing'
import { createTestDatabase, silentLogger } from '@brawltome/foundation/testing'
import { playerModule } from '@brawltome/player'
import { queueModule } from '@brawltome/queue'
import { call } from '@orpc/server'
import { createRankingProcedures } from '../api/procedures'
import { readBusiestHours } from '../db/busiest-hours'
import { rankingModule } from '../index'
import { hourMs } from './day-board-fixtures'

const newestHour = Date.parse('2026-12-21T12:00:00.000Z')

let database: TestDatabase

type Recorded = { region?: string; hoursAgo: number; games: number; scannedMinutes?: number }

async function record(hours: Recorded[]) {
  const rows = hours.map(({ region = 'EU', hoursAgo, games, scannedMinutes = 60 }) => ({
    region,
    hour_at: new Date(newestHour - hoursAgo * hourMs),
    games,
    scanned_minutes: scannedMinutes,
  }))

  await database.sql`INSERT INTO rankings.hourly_games ${database.sql(rows)}`
}

// the newest hour and the ones before it
function lastHours(count: number, games: (hoursAgo: number) => number, region?: string): Recorded[] {
  return Array.from({ length: count }, (_, hoursAgo) => ({ region, hoursAgo, games: games(hoursAgo) }))
}

function aDayEarlier(hour: Recorded): Recorded {
  return { ...hour, hoursAgo: hour.hoursAgo + 24 }
}

beforeAll(async () => {
  database = await createTestDatabase({ label: 'busiest_hours', modules: [queueModule, playerModule, rankingModule] })
}, 30_000)

afterEach(async () => {
  await database.sql`DELETE FROM rankings.hourly_games`
})

afterAll(async () => {
  await database?.drop()
}, 20_000)

describe('readBusiestHours', () => {
  test('answers nothing before the first hour is recorded', async () => {
    expect(await readBusiestHours(database.sql)).toBeNull()
  })

  test('averages each hour of the day over the last week, and no longer', async () => {
    // a busy day a week and an hour before the newest hour would lift every average
    await record(lastHours(9 * 24, (hoursAgo) => (hoursAgo < 7 * 24 ? Math.floor(hoursAgo / 24) * 10 : 9999)))

    const answer = await readBusiestHours(database.sql)

    expect(answer).toEqual({ days: 7, regions: [{ region: 'EU', games: Array.from({ length: 24 }, () => 30) }] })
  })

  test('puts the games in their utc hour, whatever zone the session is in', async () => {
    await record(lastHours(24, (hoursAgo) => (hoursAgo === 0 ? 50 : 1)))

    const answer = await database.sql.begin(async (sql) => {
      await sql`SET LOCAL TIME ZONE 'Asia/Kolkata'`

      return readBusiestHours(sql)
    })

    expect(answer?.regions[0]?.games.indexOf(50)).toBe(12)
  })

  test('covers a week of hours when the clock goes back in the zone of the session', async () => {
    const hoursUntilThen = (Date.parse('2026-10-28T12:00:00.000Z') - newestHour) / hourMs
    const recorded = lastHours(8 * 24, (hoursAgo) => (hoursAgo < 7 * 24 ? 1 : 9999))

    await record(recorded.map((hour) => ({ ...hour, hoursAgo: hour.hoursAgo - hoursUntilThen })))

    const answer = await database.sql.begin(async (sql) => {
      await sql`SET LOCAL TIME ZONE 'Europe/Amsterdam'`

      return readBusiestHours(sql)
    })

    expect(new Set(answer?.regions[0]?.games)).toEqual(new Set([1]))
  })

  test('counts an hour for the minutes it was scanned', async () => {
    await record([
      ...lastHours(24, () => 60),
      // the same hour a day earlier, with a quarter of its games in a quarter of its time
      { hoursAgo: 24, games: 15, scannedMinutes: 15 },
      // and one that took the games of the hour before it too
      { hoursAgo: 25, games: 120, scannedMinutes: 120 },
    ])

    expect(new Set((await readBusiestHours(database.sql))?.regions[0]?.games)).toEqual(new Set([60]))
  })

  test('rounds an average to whole games', async () => {
    await record([...lastHours(24, () => 1), ...lastHours(24, () => 2).map(aDayEarlier)])

    expect(new Set((await readBusiestHours(database.sql))?.regions[0]?.games)).toEqual(new Set([2]))
  })

  test('says how many days it has so far', async () => {
    await record(lastHours(10, () => 1))

    expect((await readBusiestHours(database.sql))?.days).toBe(1)

    await record([{ hoursAgo: 24, games: 1 }])

    expect((await readBusiestHours(database.sql))?.days).toBe(1)

    // counts back to the oldest hour, over the ones that were never recorded
    await record([{ hoursAgo: 47, games: 1 }])

    expect((await readBusiestHours(database.sql))?.days).toBe(2)
  })

  test('covers the same week for every region', async () => {
    await record([
      ...lastHours(3 * 24, () => 10),
      // JPN stopped a day before the newest hour, and only its hours of the same week count
      ...lastHours(7 * 24, (hoursAgo) => (hoursAgo < 6 * 24 ? 10 : 9999), 'JPN').map(aDayEarlier),
    ])

    const tens = Array.from({ length: 24 }, () => 10)

    expect(await readBusiestHours(database.sql)).toEqual({
      days: 7,
      regions: [
        { region: 'EU', games: tens },
        { region: 'JPN', games: tens },
      ],
    })
  })

  test('says nothing about an hour with under thirty scanned minutes', async () => {
    await record([
      ...lastHours(22, () => 1),
      { hoursAgo: 22, games: 1, scannedMinutes: 30 },
      { hoursAgo: 23, games: 1, scannedMinutes: 29 },
    ])

    expect((await readBusiestHours(database.sql))?.regions[0]?.games.filter((games) => games === null)).toHaveLength(1)
  })

  test('leaves out a region with less than twenty known hours', async () => {
    await record([...lastHours(20, () => 1), ...lastHours(19, () => 1, 'JPN')])

    expect((await readBusiestHours(database.sql))?.regions.map(({ region }) => region)).toEqual(['EU'])
  })
})

describe('ranking.busiestHours', () => {
  test('answers the site, and rejects callers from outside', async () => {
    await record(lastHours(24, () => 1))

    const { busiestHours } = createRankingProcedures({ database, logger: silentLogger })

    expect(await call(busiestHours, undefined, { context: { isInternalCaller: true } })).toMatchObject({ days: 1 })
    await expect(call(busiestHours, undefined, { context: { isInternalCaller: false } })).rejects.toThrow()
  })
})

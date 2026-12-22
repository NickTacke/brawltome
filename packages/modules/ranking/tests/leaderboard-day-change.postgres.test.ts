import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import type { TestDatabase } from '@brawltome/foundation/testing'
import { createTestDatabase, silentLogger } from '@brawltome/foundation/testing'
import { playerModule } from '@brawltome/player'
import { queueModule } from '@brawltome/queue'
import { call } from '@orpc/server'
import { createRankingProcedures } from '../api/procedures'
import { rankingModule } from '../index'
import type { Listed } from './day-board-fixtures'
import { hourMs, publishBoard } from './day-board-fixtures'

// published boards can't be removed, so each case has a region of its own
type Region = 'EU' | 'BRZ' | 'AUS' | 'JPN' | 'SEA' | 'ME' | 'SA'

const internalCaller = { context: { isInternalCaller: true } }
const newestScanAt = new Date('2026-12-20T12:00:00Z')

const climber = 11
const passed = 12
const newcomer = 13

let database: TestDatabase

function hoursBefore(hours: number): Date {
  return new Date(newestScanAt.getTime() - hours * hourMs)
}

function publish(scope: Region, windowAt: Date, listed: Listed[]) {
  return publishBoard(database, { scope, windowAt, listed })
}

async function insertCareer(brawlhallaId: number, name: string, guild: { id: number; name: string } | null) {
  await database.sql`
    INSERT INTO players.career_profiles
      (brawlhalla_id, player_name, guild_id, guild_name, checked_at, last_success_at, xp, level, xp_percentage,
       games, wins, match_time, damage_bomb, damage_mine, damage_spikeball, damage_sidekick,
       snowball_hits, bomb_kos, mine_kos, spikeball_kos, sidekick_kos, snowball_kos)
    VALUES (${brawlhallaId}, ${name}, ${guild?.id ?? null}, ${guild?.name ?? null}, now(), now(),
      0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0)
  `
}

async function readBoard(region: Region, mode: '1v1' | '2v2' = '1v1') {
  const { leaderboardPage } = createRankingProcedures({ database, logger: silentLogger })
  const board = await call(leaderboardPage, { mode, region, page: 1 }, internalCaller)

  if (board.status === 'unavailable') {
    throw new Error('Expected a published board')
  }

  return board
}

async function readDayChanges(region: Region) {
  const { entries } = await readBoard(region)

  return entries.map(({ dayChange }) => dayChange)
}

beforeAll(async () => {
  database = await createTestDatabase({
    label: 'leaderboard_day_change',
    modules: [queueModule, playerModule, rankingModule],
  })
}, 30_000)

afterAll(async () => {
  await database?.drop()
}, 20_000)

describe('the change over a day', () => {
  test('counts places, rating and games from the oldest scan of the day', async () => {
    await publish('EU', hoursBefore(25), [{ id: climber, rating: 1_000, wins: 1 }])

    await publish('EU', hoursBefore(24), [
      { id: passed, rating: 2_200, wins: 50 },
      { id: climber, rating: 2_100, wins: 40, losses: 10 },
    ])

    await publish('EU', hoursBefore(12), [{ id: climber, rating: 2_150, wins: 45, losses: 11 }])

    await publish('EU', newestScanAt, [
      { id: climber, rating: 2_300, wins: 52, losses: 13 },
      { id: passed, rating: 2_200, wins: 50 },
      { id: newcomer, rating: 2_000, wins: 20 },
    ])

    expect(await readDayChanges('EU')).toEqual([
      { placesClimbed: 1, rating: 200, wins: 12, losses: 3 },
      { placesClimbed: -1, rating: 0, wins: 0, losses: 0 },
      null,
    ])
  })

  test('is unknown while the board was scanned for less than most of a day', async () => {
    await publish('BRZ', hoursBefore(19), [{ id: climber, rating: 2_100, wins: 40 }])
    await publish('BRZ', newestScanAt, [{ id: climber, rating: 2_300, wins: 52 }])

    expect(await readDayChanges('BRZ')).toEqual([null])
  })

  test('is unknown for a player whose season started again', async () => {
    await publish('AUS', hoursBefore(24), [{ id: climber, rating: 2_500, wins: 200 }])
    await publish('AUS', newestScanAt, [{ id: climber, rating: 1_900, wins: 5 }])

    expect(await readDayChanges('AUS')).toEqual([null])
  })

  test('is unknown for a new season with more games than the old one had', async () => {
    await publish('SA', hoursBefore(24), [{ id: climber, rating: 2_200, wins: 10, losses: 2 }])
    await publish('SA', newestScanAt, [{ id: climber, rating: 1_800, wins: 12, losses: 4 }])

    expect(await readDayChanges('SA')).toEqual([null])
  })

  test('compares a board with its own older scan only', async () => {
    const listed = [{ id: climber, rating: 2_300, wins: 52 }]

    await publishBoard(database, { scope: 'all', windowAt: hoursBefore(24), listed })
    await publishBoard(database, { scope: 'JPN', windowAt: hoursBefore(24), listed, mode: 'solo2v2' })
    await publish('JPN', newestScanAt, listed)

    expect(await readDayChanges('JPN')).toEqual([null])
  })
})

test('high games leaves out the few who play far more than everyone else', async () => {
  const listed = Array.from({ length: 100 }, (_, index) => ({
    id: index + 1,
    rating: 2_000 - index,
    wins: index === 0 ? 5_000 : index,
    losses: 0,
  }))

  await publish('SEA', newestScanAt, listed)

  expect((await readBoard('SEA')).highGames).toBe(98)
})

test("rows carry the guild from the player's career", async () => {
  await insertCareer(climber, 'Climber', { id: 7, name: 'Valhalla' })
  await insertCareer(passed, 'Passed', null)

  await publish('ME', newestScanAt, [
    { id: climber, rating: 2_300, wins: 52 },
    { id: passed, rating: 2_200, wins: 50 },
  ])

  const { entries } = await readBoard('ME')

  expect(entries.map(({ identity }) => identity)).toMatchObject([
    { player: { name: 'Climber', guild: { id: 7, name: 'Valhalla' } } },
    { player: { name: 'Passed', guild: null } },
  ])
})

test('a team of two has one change over the day, and each teammate their own guild', async () => {
  const [captain, teammate, other] = [21, 22, 23]
  const mode = '2v2'

  await insertCareer(captain, 'Captain', { id: 7, name: 'Valhalla' })
  await insertCareer(teammate, 'Teammate', { id: 8, name: 'Asgard' })

  // the captain's other team is no older version of this one
  await publishBoard(database, {
    scope: 'EU',
    windowAt: hoursBefore(24),
    mode,
    listed: [
      { id: captain, teammateId: other, rating: 2_400, wins: 90 },
      { id: captain, teammateId: teammate, rating: 2_100, wins: 40 },
    ],
  })

  await publishBoard(database, {
    scope: 'EU',
    windowAt: newestScanAt,
    mode,
    listed: [{ id: captain, teammateId: teammate, rating: 2_180, wins: 46 }],
  })

  const { entries } = await readBoard('EU', mode)

  expect(entries).toMatchObject([
    {
      dayChange: { placesClimbed: 1, rating: 80, wins: 6, losses: 0 },
      identity: {
        players: [
          { name: 'Captain', guild: { id: 7, name: 'Valhalla' } },
          { name: 'Teammate', guild: { id: 8, name: 'Asgard' } },
        ],
      },
    },
  ])
})

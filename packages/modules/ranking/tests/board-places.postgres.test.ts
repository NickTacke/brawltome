import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import type { TestDatabase } from '@brawltome/foundation/testing'
import { captureStatements, createTestDatabase } from '@brawltome/foundation/testing'
import { playerTestModules } from '@brawltome/player/testing'
import { leaderboardSourcePageSize } from '../domain/leaderboard-source'
import { rankingModule, readBoardPlaces, readValhallanList } from '../index'
import type { Listed } from './day-board-fixtures'
import { publishBoard } from './day-board-fixtures'

const earlier = new Date('2026-12-23T11:45:00.000Z')
const latest = new Date('2026-12-23T12:00:00.000Z')
const inProgress = new Date('2026-12-23T12:15:00.000Z')

const nowhere = { globalRank: null, regionRank: null, valhallan: null }

const anna: Listed = { id: 1, rating: 2_700, wins: 40, tier: 'Valhallan' }
const bram: Listed = { id: 2, rating: 2_600, wins: 40 }
const cleo: Listed = { id: 3, rating: 2_650, wins: 40, tier: 'Valhallan 1' }
// brawlhalla lists them among the first, rated below everyone the full EU board can vouch for
const faded: Listed = { id: 4, rating: 1_500, wins: 40 }

const europeans = Array.from({ length: leaderboardSourcePageSize - 3 }, (_, index) => ({
  id: 100 + index,
  rating: 2_500 - index,
  wins: 20,
}))

let database: TestDatabase

beforeAll(async () => {
  database = await createTestDatabase({
    label: 'ranking_board_places',
    modules: [...playerTestModules, rankingModule],
  })

  const boards = [
    { scope: 'EU', windowAt: earlier, listed: [bram, anna] },
    { scope: 'all', windowAt: earlier, listed: [{ ...bram, rating: 2_900, tier: 'Valhallan' }, anna] },
    { scope: 'EU', windowAt: latest, listed: [faded, anna, bram, ...europeans] },
    { scope: 'US-E', windowAt: latest, listed: [cleo, bram] },
    { scope: 'all', windowAt: latest, listed: [anna, cleo, bram, ...europeans, faded] },
  ] as const

  for (const board of boards) {
    await publishBoard(database, { ...board, listed: [...board.listed] })
  }

  await publishBoard(database, {
    scope: 'all',
    windowAt: latest,
    mode: '2v2',
    listed: [
      { id: 2, teammateId: 5, rating: 2_600, wins: 40, tier: 'Valhallan' },
      { id: 1, teammateId: 2, rating: 2_500, wins: 40, tier: 'Valhallan' },
      { id: 3, teammateId: 6, rating: 2_100, wins: 40 },
    ],
  })

  await publishBoard(database, {
    scope: 'all',
    windowAt: latest,
    mode: 'solo2v2',
    listed: [
      { id: 6, rating: 2_600, wins: 40, tier: 'Valhallan' },
      { id: 2, rating: 2_100, wins: 40 },
    ],
  })

  await publishBoard(database, {
    scope: 'all',
    windowAt: inProgress,
    listed: [{ id: 100, rating: 2_900, wins: 40, tier: 'Valhallan' }],
    isFinalized: false,
  })
}, 30_000)

afterAll(async () => {
  await database?.drop()
}, 20_000)

describe('readBoardPlaces', () => {
  test('gives each player their place on the board of their region and on the global one', async () => {
    const places = await readBoardPlaces(database.sql, [
      { brawlhallaId: 1, region: 'EU' },
      { brawlhallaId: 2, region: 'EU' },
      { brawlhallaId: 3, region: 'US-E' },
      { brawlhallaId: 100, region: null },
    ])

    expect(places.get(1)).toMatchObject({ globalRank: 1, regionRank: 1 })
    expect(places.get(2)).toMatchObject({ globalRank: 3, regionRank: 2 })
    expect(places.get(3)).toMatchObject({ globalRank: 2, regionRank: 1 })
    expect(places.get(100)).toMatchObject({ globalRank: 4, regionRank: null })
  })

  test('has null for a place the board says nothing about, and for players on none', async () => {
    const places = await readBoardPlaces(database.sql, [
      { brawlhallaId: 4, region: 'EU' },
      { brawlhallaId: 1, region: 'US-E' },
      { brawlhallaId: 999, region: 'EU' },
    ])

    expect(places.get(4)).toMatchObject({ globalRank: leaderboardSourcePageSize + 1, regionRank: null })
    expect(places.get(1)?.regionRank).toBeNull()
    expect(places.get(999)).toEqual(nowhere)
  })

  test('says who is Valhallan in each mode, with teams by their pair', async () => {
    const places = await readBoardPlaces(
      database.sql,
      [1, 2, 3, 5, 6, 100].map((brawlhallaId) => ({ brawlhallaId, region: null })),
    )

    const pair = (brawlhallaIdOne: number, brawlhallaIdTwo: number) => ({ brawlhallaIdOne, brawlhallaIdTwo })
    const nothing = { oneVsOne: false, fixedTwoVsTwoTeams: [], soloTwoVsTwo: false }

    expect(places.get(1)?.valhallan).toEqual({ ...nothing, oneVsOne: true, fixedTwoVsTwoTeams: [pair(1, 2)] })
    expect(places.get(2)?.valhallan?.oneVsOne).toBe(false)
    expect(places.get(2)?.valhallan?.soloTwoVsTwo).toBe(false)
    expect(new Set(places.get(2)?.valhallan?.fixedTwoVsTwoTeams)).toEqual(new Set([pair(1, 2), pair(2, 5)]))
    expect(places.get(3)?.valhallan).toEqual({ ...nothing, oneVsOne: true })
    expect(places.get(5)?.valhallan).toEqual({ ...nothing, fixedTwoVsTwoTeams: [pair(2, 5)] })
    expect(places.get(6)?.valhallan).toEqual({ ...nothing, soloTwoVsTwo: true })
    expect(places.get(100)?.valhallan).toBeNull()
  })

  test('sends as many queries for a hundred players as for one', async () => {
    const statementsFor = (count: number) =>
      captureStatements(database.connectionString, ({ sql }) =>
        readBoardPlaces(
          sql,
          Array.from({ length: count }, (_, index) => ({ brawlhallaId: index + 1, region: index % 2 ? 'EU' : 'US-E' })),
        ),
      )

    expect(await statementsFor(1)).toHaveLength(2)
    expect(await statementsFor(100)).toHaveLength(2)
  })
})

describe('readValhallanList', () => {
  test('lists everyone the newest finished boards have as Valhallan', async () => {
    const list = await readValhallanList(database.sql)

    expect(new Set(list.oneVsOne)).toEqual(new Set([1, 3]))
    expect(list.soloTwoVsTwo).toEqual([6])

    expect(new Set(list.fixedTwoVsTwoTeams)).toEqual(
      new Set([
        { brawlhallaIdOne: 1, brawlhallaIdTwo: 2 },
        { brawlhallaIdOne: 2, brawlhallaIdTwo: 5 },
      ]),
    )
  })
})

import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import type { SeasonLegendsContract } from '@brawltome/contracts'
import { seasonLegendsSchema } from '@brawltome/contracts'
import type { TestDatabase } from '@brawltome/foundation/testing'
import { createTestDatabase, silentLogger } from '@brawltome/foundation/testing'
import { playerModule } from '@brawltome/player'
import { queueModule } from '@brawltome/queue'
import { call } from '@orpc/server'
import { createStatisticsProcedures } from '../api/procedures'
import { readSeasonLegends } from '../api/read-season-legends'
import { statisticsModule } from '../index'
import type { CollectedPlayer } from './season-legend-fixtures'
import { insertCareer, insertCollectedRun, insertRefreshedPlayer, insertReset } from './season-legend-fixtures'

const random = 2
const bodvar = 3
const cassidy = 4
const orion = 5
const unknownLegend = 9_999

const beforeSeasonForty = '2026-03-01T12:00:00.000Z'
const lastSeason = '2026-04-10T12:00:00.000Z'
const seasonStart = '2026-06-24T14:00:00.000Z'
const beforeTheStart = '2026-06-24T13:59:59.000Z'
const thisSeason = '2026-07-01T12:00:00.000Z'
const laterThisSeason = '2026-07-02T12:00:00.000Z'
const latestThisSeason = '2026-07-03T12:00:00.000Z'

const internalCaller = { context: { isInternalCaller: true } }
const outsideCaller = { context: { isInternalCaller: false } }

type SeasonLegends = NonNullable<SeasonLegendsContract>

let database: TestDatabase
let withoutStarts: SeasonLegendsContract
let firstSeason: SeasonLegendsContract
let withoutLadder: SeasonLegendsContract
let oneShort: SeasonLegendsContract
let withoutLastSeason: SeasonLegends
let answer: SeasonLegends

function playing(
  brawlhallaId: number,
  legendId: number,
  observedAt: string,
  changes: Partial<CollectedPlayer> = {},
): CollectedPlayer {
  return { brawlhallaId, observedAt, legends: [{ legendId, games: 10, wins: 6 }], ...changes }
}

function crowd(firstId: number, count: number, legendId: number, observedAt: string): CollectedPlayer[] {
  return Array.from({ length: count }, (_, index) => playing(firstId + index, legendId, observedAt))
}

function legendIn(legends: SeasonLegendsContract, nameKey: string) {
  const found = legends?.legends.find(({ legendNameKey }) => legendNameKey === nameKey)

  if (!found) {
    throw new Error(`no legend ${nameKey}`)
  }

  return found
}

async function readExpected(): Promise<SeasonLegends> {
  const legends = await readSeasonLegends(database)

  if (!legends) {
    throw new Error('no season legends')
  }

  return legends
}

type Standings = { firstId: number; count: number; region?: string; rating?: number; games?: number; at?: string }

async function insertStandings({
  firstId,
  count,
  region = 'EU',
  rating = 2000,
  games = 10,
  at = thisSeason,
}: Standings) {
  await database.sql`
    INSERT INTO players.leaderboard_ranked_observations
      (brawlhalla_id, region, rating, peak_rating, tier, wins, games, observed_at)
    SELECT brawlhalla_id, ${region}, ${rating}, ${rating}, NULL, 0, ${games}, ${at}
    FROM generate_series(${firstId}::int, ${firstId + count - 1}::int) AS brawlhalla_id
  `
}

// three in four of the players on the ladder are in europe, once the standings that don't count are left out
async function insertLadder() {
  await insertStandings({ firstId: 1, count: 30 })
  await insertStandings({ firstId: 101, count: 10, region: 'US-E' })
  await insertStandings({ firstId: 201, count: 40, region: 'US-E', rating: 1999 })
  await insertStandings({ firstId: 301, count: 40, region: 'US-E', games: 0 })
  await insertStandings({ firstId: 401, count: 40, region: 'US-E', at: beforeTheStart })
}

async function insertRefreshedPlayers(players: CollectedPlayer[]) {
  for (const player of players) {
    await insertRefreshedPlayer(database, player)
  }
}

// none of these may count
const leftOut = [
  playing(2001, bodvar, thisSeason, { rating: 1999 }),
  playing(2002, bodvar, thisSeason, { legends: [{ legendId: bodvar, games: 9, wins: 9 }] }),
  playing(2003, bodvar, thisSeason, { region: 'MOON' }),
  // was diamond when collected
  playing(3003, cassidy, laterThisSeason, { rating: 1999 }),
]

// europe has 396 on cassidy, one on bodvar and one on each legend without a name. the east coast has ten on bodvar
async function insertThisSeason() {
  await insertRefreshedPlayers([...crowd(1000, 395, cassidy, thisSeason), ...leftOut])

  await insertRefreshedPlayer(
    database,
    playing(1999, cassidy, thisSeason, {
      legends: [
        { legendId: cassidy, games: 10, wins: 6 },
        { legendId: orion, games: 0, wins: 0 },
      ],
    }),
  )

  await insertCollectedRun(database, {
    players: [
      // seen twice, and moved from cassidy to bodvar in between
      playing(3000, cassidy, thisSeason),
      // refreshed since
      playing(1000, bodvar, seasonStart),
      playing(3001, unknownLegend, seasonStart),
      playing(3002, random, seasonStart),
      playing(3003, bodvar, thisSeason),
      // dropped before the next run
      playing(3004, bodvar, thisSeason),
    ],
  })

  const moved = playing(3000, bodvar, laterThisSeason, {
    legends: [
      { legendId: bodvar, games: 10, wins: 6 },
      { legendId: orion, games: 0, wins: 0 },
    ],
  })

  await insertCollectedRun(database, {
    players: [moved, playing(3004, bodvar, laterThisSeason, { rating: 1999 })],
  })

  await insertCareer(database, 3000, latestThisSeason)
}

beforeAll(async () => {
  database = await createTestDatabase({
    label: 'statistics_season_legends',
    modules: [queueModule, playerModule, statisticsModule],
  })

  withoutStarts = await readSeasonLegends(database)

  // season 40 has 399 players in europe from a run and one from a refresh, and what came before can be any season
  await insertCollectedRun(database, { players: crowd(4000, 400, cassidy, beforeSeasonForty) })

  await insertCollectedRun(database, {
    players: [...crowd(5000, 299, bodvar, lastSeason), ...crowd(6000, 100, cassidy, beforeTheStart)],
  })

  await insertRefreshedPlayer(database, playing(2000, bodvar, beforeTheStart))
  await insertRefreshedPlayer(database, playing(2004, bodvar, beforeTheStart, { region: 'US-E' }))
  await insertReset(database, { firstId: 100, day: '2026-03-25T15:00:00.000Z' })

  withoutLadder = await readSeasonLegends(database)

  await insertStandings({ firstId: 501, count: 1, at: lastSeason })

  firstSeason = await readSeasonLegends(database)

  await insertReset(database, { firstId: 200, day: '2026-06-24T15:00:00.000Z' })
  await insertThisSeason()
  await insertLadder()

  oneShort = await readSeasonLegends(database)

  const eastCoast = crowd(7000, 10, bodvar, thisSeason).map((player) => ({ ...player, region: 'US-E' as const }))

  await insertRefreshedPlayers(eastCoast)

  withoutLastSeason = await readExpected()

  await insertCollectedRun(database, { players: [playing(5999, bodvar, lastSeason)] })
  await insertCollectedRun(database, { region: 'US-E', players: crowd(8000, 10, cassidy, lastSeason) })

  answer = await readExpected()
}, 60_000)

afterAll(async () => {
  await database?.drop()
}, 20_000)

describe('readSeasonLegends', () => {
  test('is null before any season start has been seen', () => {
    expect(withoutStarts).toBeNull()
  })

  test('has nothing to compare the first detected season with', () => {
    expect(firstSeason?.season).toBe(40)

    expect(firstSeason?.scopes).toEqual([
      { scope: 'all', players: 401 },
      { scope: 'EU', players: 400 },
    ])

    expect(legendIn(firstSeason, 'bodvar').picks[0]).toMatchObject({ share: 0.75, lastShare: null, changeMargin: null })
  })

  test('names no legends while too few players were seen this season', () => {
    expect(oneShort).toMatchObject({ season: 41, startsAt: seasonStart, legends: [] })
    expect(oneShort?.scopes).toEqual([{ scope: 'all', players: 399 }])
  })

  test('names no legends without a ladder to weigh the regions by', () => {
    expect(withoutLadder).toMatchObject({
      season: 40,
      legends: [],
      scopes: [{ scope: 'all', players: 401 }, { scope: 'EU' }],
    })
  })

  test('needs 400 players last season to compare with', () => {
    expect(legendIn(withoutLastSeason, 'bodvar').picks[0]).toMatchObject({ lastShare: null, changeMargin: null })
  })

  test('counts each player once, from a refresh or a run, as last seen', () => {
    expect(seasonLegendsSchema.parse(answer)).toMatchObject({ season: 41, ratingFloor: 2000, gamesFloor: 10 })
    expect(answer.scopes).toEqual([{ scope: 'all', players: 409 }])

    expect(legendIn(answer, 'cassidy')).toMatchObject({ players: 396, games: 3960 })

    expect(legendIn(answer, 'bodvar')).toMatchObject({
      weapons: ['Hammer', 'Sword'],
      players: 11,
      games: 110,
      winRate: 0.6,
      winEdge: 0,
    })
  })

  test('weighs each region by its players on the ladder, in both seasons', () => {
    const [bodvarPicks] = legendIn(answer, 'bodvar').picks
    const [cassidyPicks] = legendIn(answer, 'cassidy').picks

    expect(bodvarPicks?.share).toBeCloseTo(0.75 * (1 / 399) + 0.25, 10)
    expect(bodvarPicks?.lastShare).toBeCloseTo(0.75 * 0.75, 10)
    expect(cassidyPicks?.share).toBeCloseTo(0.75 * (396 / 399), 10)
    expect(cassidyPicks?.lastShare).toBeCloseTo(0.75 * 0.25 + 0.25, 10)
  })

  test('leaves out legends without games or a name', () => {
    expect(answer.legends.map(({ legendNameKey }) => legendNameKey).sort()).toEqual(['bodvar', 'cassidy'])
  })
})

describe('statistics.seasonLegends', () => {
  test('answers the season legends and keeps them for a while', async () => {
    const { seasonLegends } = createStatisticsProcedures({ database, logger: silentLogger })

    expect(await call(seasonLegends, undefined, internalCaller)).toEqual(answer)

    await insertRefreshedPlayer(database, playing(9000, bodvar, thisSeason))

    expect(await call(seasonLegends, undefined, internalCaller)).toEqual(answer)
  })

  test('does not keep an answer it cannot give', async () => {
    const loggedEvents: string[] = []
    const logger = { ...silentLogger, error: (event: string) => void loggedEvents.push(event) }
    const { seasonLegends } = createStatisticsProcedures({ database, logger })

    await insertRefreshedPlayer(
      database,
      playing(9001, orion, thisSeason, { legends: [{ legendId: orion, games: 10, wins: 11 }] }),
    )

    await expect(call(seasonLegends, undefined, internalCaller)).rejects.toThrow()
    expect(loggedEvents).toEqual(['statistics.season_legends.read_failed'])

    await database.sql`UPDATE players.ranked_legends SET wins = 6 WHERE brawlhalla_id = 9001`

    expect(legendIn(await call(seasonLegends, undefined, internalCaller), 'orion').players).toBe(1)
  })

  test('rejects callers from outside', async () => {
    const { seasonLegends } = createStatisticsProcedures({ database, logger: silentLogger })

    await expect(call(seasonLegends, undefined, outsideCaller)).rejects.toThrow()
  })
})

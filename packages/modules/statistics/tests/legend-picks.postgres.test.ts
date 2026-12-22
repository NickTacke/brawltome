import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import type { LegendPicksContract } from '@brawltome/contracts'
import { legendPicksSchema } from '@brawltome/contracts'
import type { TestDatabase } from '@brawltome/foundation/testing'
import { createTestDatabase, silentLogger } from '@brawltome/foundation/testing'
import { playerModule } from '@brawltome/player'
import { queueModule } from '@brawltome/queue'
import { call } from '@orpc/server'
import { createStatisticsProcedures } from '../api/procedures'
import { readLegendPicks } from '../api/read-legend-picks'
import { statisticsModule } from '../index'
import type { CollectedPlayer } from './season-legend-fixtures'
import { insertCareer, insertCollectedRun, insertRefreshedPlayer, insertReset } from './season-legend-fixtures'

const random = 2
const bodvar = 3
const cassidy = 4
const orion = 5
const unknownLegend = 9_999

const lastSeasonStart = '2026-03-25T14:00:00.000Z'
const lastSeason = '2026-04-10T12:00:00.000Z'
const seasonStart = '2026-06-24T14:00:00.000Z'
const thisSeason = '2026-07-01T12:00:00.000Z'
const laterThisSeason = '2026-07-02T12:00:00.000Z'

const internalCaller = { context: { isInternalCaller: true } }
const outsideCaller = { context: { isInternalCaller: false } }

let database: TestDatabase
let withoutStarts: LegendPicksContract
let firstSeason: LegendPicksContract
let tooFew: LegendPicksContract
let withoutLadder: LegendPicksContract
let oneShort: LegendPicksContract
let answer: LegendPicksContract
let withStored: LegendPicksContract

function crowd(
  firstId: number,
  count: number,
  legendId: number,
  observedAt: string,
  rating?: number,
): CollectedPlayer[] {
  return Array.from({ length: count }, (_, index) => ({
    brawlhallaId: firstId + index,
    observedAt,
    rating,
    legends: [{ legendId, games: 10, wins: 6 }],
  }))
}

type Standing = { region?: string; rating?: number; games?: number }

async function insertStandings(firstId: number, count: number, standing: Standing = {}) {
  const { region = 'EU', rating = 2000, games = 10 } = standing

  await database.sql`
    INSERT INTO players.leaderboard_ranked_observations
      (brawlhalla_id, region, rating, peak_rating, tier, wins, games, observed_at)
    SELECT brawlhalla_id, ${region}, ${rating}, ${rating}, NULL, 0, ${games}, ${thisSeason}
    FROM generate_series(${firstId}::int, ${firstId + count - 1}::int) AS brawlhalla_id
  `
}

async function insertStoredPicks(players: CollectedPlayer[], startsAt = seasonStart) {
  for (const { brawlhallaId, observedAt, rating = 2100, legends } of players) {
    await database.sql`
      INSERT INTO statistics.season_picks
        (season_starts_at, brawlhalla_id, region, checked_at, observed_at, rating, legends)
      VALUES (${startsAt}, ${brawlhallaId}, 'EU', ${observedAt}, ${observedAt}, ${rating}, ${database.sql.json(legends)})
    `
  }
}

function legendIn(legends: LegendPicksContract, nameKey: string) {
  const found = legends?.legends.find(({ legendNameKey }) => legendNameKey === nameKey)

  if (!found) {
    throw new Error(`no legend ${nameKey}`)
  }

  return found
}

beforeAll(async () => {
  database = await createTestDatabase({
    label: 'statistics_legend_picks',
    modules: [queueModule, playerModule, statisticsModule],
  })

  withoutStarts = await readLegendPicks(database)

  await insertReset(database, { firstId: 100, day: '2026-03-25T15:00:00.000Z' })

  // 399 who come back, and 100 who don't
  await insertCollectedRun(database, {
    players: [...crowd(5000, 399, cassidy, lastSeason), ...crowd(6000, 100, bodvar, lastSeason)],
  })

  withoutLadder = await readLegendPicks(database)

  // 49 of them are never seen
  await insertStandings(1, 49)
  await insertStandings(5000, 400)
  await insertStandings(6000, 100)
  await insertStandings(7000, 50)
  await insertStandings(7100, 1)
  await insertStandings(8000, 400, { region: 'US-E' })
  // neither is one of the players the shares are about
  await insertStandings(701, 50, { games: 9 })
  await insertStandings(801, 50, { rating: 1999 })
  await insertStandings(901, 50, { region: 'MOON' })

  firstSeason = await readLegendPicks(database)

  await insertReset(database, { firstId: 200, day: '2026-06-24T15:00:00.000Z' })

  tooFew = await readLegendPicks(database)

  // the east coast has enough players this season, but nobody was seen in the last
  await insertCollectedRun(database, { region: 'US-E', players: crowd(8000, 400, cassidy, thisSeason) })

  // played cassidy until the next run saw them on bodvar
  await insertCollectedRun(database, { players: crowd(7000, 1, cassidy, seasonStart) })

  // refreshed, but not since the season started
  await insertRefreshedPlayer(database, {
    brawlhallaId: 1,
    observedAt: lastSeason,
    legends: [{ legendId: bodvar, games: 10, wins: 6 }],
  })

  // a quarter of the 400 moved to bodvar, and the 50 who are new play nothing else
  await insertCollectedRun(database, {
    players: [
      ...crowd(5000, 300, cassidy, thisSeason),
      ...crowd(5300, 100, bodvar, thisSeason),
      ...crowd(7000, 50, bodvar, thisSeason),
      {
        brawlhallaId: 7100,
        observedAt: thisSeason,
        legends: [
          { legendId: random, games: 10, wins: 6 },
          { legendId: unknownLegend, games: 10, wins: 6 },
          { legendId: orion, games: 0, wins: 0 },
        ],
      },
    ],
  })

  // the runs collect careers too, and those say nothing about the season
  await insertCareer(database, 5300, laterThisSeason)

  oneShort = await readLegendPicks(database)

  // was not diamond yet last season, but is the same player
  await insertCollectedRun(database, { players: crowd(5399, 1, cassidy, lastSeason, 1700) })

  answer = await readLegendPicks(database)

  // the 49 nobody had seen, who got to diamond after that. one of them has moved to the east coast since
  await insertStoredPicks(crowd(1, 49, bodvar, thisSeason, 1950))

  await database.sql`
    UPDATE players.leaderboard_ranked_observations SET region = 'US-E' WHERE brawlhalla_id = 1
  `

  // newer than the run that saw them on cassidy
  await insertStoredPicks(crowd(5000, 1, bodvar, laterThisSeason))
  // a read without legends, which says less than the run did
  await insertStoredPicks([{ brawlhallaId: 5001, observedAt: laterThisSeason, legends: [] }])

  // was not diamond yet at their last refresh
  await insertStandings(9500, 1)

  await insertRefreshedPlayer(database, {
    brawlhallaId: 9500,
    rating: 1990,
    observedAt: thisSeason,
    legends: [
      { legendId: bodvar, games: 10, wins: 6 },
      { legendId: orion, games: 0, wins: 0 },
    ],
  })

  // no longer on the ladder's top
  await insertStoredPicks(crowd(801, 1, bodvar, thisSeason))
  // two who were seen last season, and one whose first games of this one came in under the last
  await insertStoredPicks(crowd(7000, 2, cassidy, lastSeason), lastSeasonStart)
  await insertStoredPicks(crowd(7002, 1, bodvar, thisSeason), lastSeasonStart)
  // on the ladder, but only seen last season
  await insertStoredPicks(crowd(6001, 1, cassidy, lastSeason), lastSeasonStart)

  withStored = await readLegendPicks(database)
}, 60_000)

afterAll(async () => {
  await database?.drop()
}, 20_000)

describe('readLegendPicks', () => {
  test('is null before any season start has been seen', () => {
    expect(withoutStarts).toBeNull()
  })

  test('has no changes in the first detected season', () => {
    expect(firstSeason).toMatchObject({ season: 40, changeScopes: [] })
    expect(legendIn(firstSeason, 'cassidy').changes).toEqual([])
  })

  test('needs 400 players seen in both seasons for a change', () => {
    expect(oneShort).toMatchObject({ season: 41, startsAt: seasonStart, changeScopes: [] })
    expect(legendIn(oneShort, 'cassidy').changes).toEqual([])
  })

  test('names no legends while too few players were seen, or without a ladder to weigh the regions by', () => {
    expect(tooFew).toMatchObject({ season: 41, legends: [], scopes: [{ scope: 'all', players: 0 }] })
    expect(withoutLadder).toMatchObject({ season: 40, legends: [] })
    expect(withoutLadder?.scopes[0]).toEqual({ scope: 'all', players: 0, ladderPlayers: 0 })
  })

  test('says how many players it counted, and how many the ladder holds', () => {
    expect(legendPicksSchema.parse(answer)?.scopes).toEqual([
      { scope: 'all', players: 851, ladderPlayers: 1000 },
      { scope: 'US-E', players: 400, ladderPlayers: 400 },
      { scope: 'EU', players: 451, ladderPlayers: 600 },
    ])
  })

  test('counts everybody of this season for the picks', () => {
    const [worldwide, eastCoast, europe] = legendIn(answer, 'bodvar').picks

    expect(worldwide?.share).toBeCloseTo(0.6 * (150 / 451), 10)
    expect(eastCoast).toEqual({ scope: 'US-E', share: 0 })
    expect(europe?.share).toBeCloseTo(150 / 451, 10)
  })

  test('compares the same players for the changes', () => {
    expect(answer?.changeScopes).toEqual([
      { scope: 'all', players: 400 },
      { scope: 'EU', players: 400 },
    ])

    expect(legendIn(answer, 'bodvar').changes).toMatchObject([
      { scope: 'all', from: 0, to: 0.25 },
      { scope: 'EU', from: 0, to: 0.25 },
    ])

    expect(legendIn(answer, 'cassidy').changes[0]).toMatchObject({ from: 1, to: 0.75 })
  })

  test('adds the players the season picks saw, and counts them where they stand now', () => {
    expect(withStored?.scopes).toEqual([
      { scope: 'all', players: 901, ladderPlayers: 1001 },
      { scope: 'US-E', players: 401, ladderPlayers: 401 },
      { scope: 'EU', players: 500, ladderPlayers: 600 },
    ])
  })

  test('takes the newest picks of a player, wherever they come from', () => {
    const [, eastCoast, europe] = legendIn(withStored, 'bodvar').picks

    expect(eastCoast?.share).toBeCloseTo(1 / 401, 10)
    expect(europe?.share).toBeCloseTo((150 + 48 + 1 + 1) / 500, 10)
  })

  test('compares with the season picks of last season, but not with games from after it ended', () => {
    expect(withStored?.changeScopes).toEqual([
      { scope: 'all', players: 402 },
      { scope: 'EU', players: 402 },
    ])

    expect(legendIn(withStored, 'bodvar').changes[0]).toMatchObject({ from: 0, to: 103 / 402 })
  })

  test.each([
    ['a run', () => answer],
    ['a refresh', () => withStored],
  ])('leaves out what is not a legend, and legends without games in %s', (_source, read) => {
    expect(
      read()
        ?.legends.map(({ legendNameKey }) => legendNameKey)
        .sort(),
    ).toEqual(['bodvar', 'cassidy'])
  })
})

describe('statistics.legendPicks', () => {
  test('answers the site and keeps the answer for a while', async () => {
    const { legendPicks } = createStatisticsProcedures({ database, logger: silentLogger })

    expect(await call(legendPicks, undefined, internalCaller)).toEqual(withStored)

    await insertStandings(9600, 1)

    expect(await call(legendPicks, undefined, internalCaller)).toEqual(withStored)
  })

  test('rejects callers from outside', async () => {
    const { legendPicks } = createStatisticsProcedures({ database, logger: silentLogger })

    await expect(call(legendPicks, undefined, outsideCaller)).rejects.toThrow()
  })

  test('does not keep an answer it cannot give', async () => {
    const loggedEvents: string[] = []
    const logger = { ...silentLogger, error: (event: string) => void loggedEvents.push(event) }
    const { legendPicks } = createStatisticsProcedures({ database, logger })

    await insertStandings(9001, 1)

    await insertRefreshedPlayer(database, {
      brawlhallaId: 9001,
      observedAt: thisSeason,
      legends: [{ legendId: orion, games: 10, wins: 11 }],
    })

    await expect(call(legendPicks, undefined, internalCaller)).rejects.toThrow()
    expect(loggedEvents).toEqual(['statistics.legend_picks.read_failed'])

    await database.sql`UPDATE players.ranked_legends SET wins = 6 WHERE brawlhalla_id = 9001`

    expect(legendIn(await call(legendPicks, undefined, internalCaller), 'orion').players).toBe(1)
  })
})

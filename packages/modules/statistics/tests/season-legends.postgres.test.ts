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
import { insertCollectedBoard, insertGeneration, insertRefreshedPlayer, insertReset } from './season-legend-fixtures'

const bodvar = 3
const cassidy = 4
const unknownLegend = 9_999

const lastSeason = '2026-04-10T12:00:00.000Z'
const seasonStart = '2026-06-24T14:00:00.000Z'
const beforeTheStart = '2026-06-24T13:59:59.000Z'
const thisSeason = '2026-07-01T12:00:00.000Z'
const laterThisSeason = '2026-07-02T12:00:00.000Z'

const internalCaller = { context: { isInternalCaller: true } }
const outsideCaller = { context: { isInternalCaller: false } }

let database: TestDatabase
let withoutStarts: SeasonLegendsContract
let early: SeasonLegendsContract
let answer: NonNullable<SeasonLegendsContract>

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

function legend(nameKey: string) {
  const found = answer.legends.find(({ legendNameKey }) => legendNameKey === nameKey)

  if (!found) {
    throw new Error(`no legend ${nameKey}`)
  }

  return found
}

async function insertLadder(players: number) {
  await database.sql`
    INSERT INTO players.leaderboard_ranked_observations
      (brawlhalla_id, region, rating, peak_rating, tier, wins, games, observed_at)
    SELECT brawlhalla_id, 'EU', 1900, 1900, NULL, 6, 10, ${thisSeason}
    FROM generate_series(1, ${players}::int) AS brawlhalla_id
  `
}

// 398 cassidy players from refreshes, and none of the others may count
async function insertRefreshedPlayers() {
  const counted = crowd(1000, 398, cassidy, thisSeason)

  const leftOut = [
    playing(2000, bodvar, beforeTheStart),
    playing(2001, bodvar, thisSeason, { rating: 1679 }),
    playing(2002, bodvar, thisSeason, { legends: [{ legendId: bodvar, games: 9, wins: 9 }] }),
  ]

  for (const player of [...counted, ...leftOut]) {
    await insertRefreshedPlayer(database, player)
  }
}

async function insertCollectedPlayers() {
  const generationId = await insertGeneration(database)

  await insertCollectedBoard(database, {
    generationId,
    bracket: 'Platinum',
    players: [
      // seen on both boards, and moved from cassidy to bodvar in between
      playing(3000, cassidy, thisSeason),
      // refreshed since
      playing(1000, bodvar, seasonStart),
      playing(3001, unknownLegend, seasonStart),
      playing(3002, bodvar, thisSeason, { rating: 1679 }),
    ],
  })

  await insertCollectedBoard(database, {
    generationId,
    bracket: 'Diamond+',
    players: [playing(3000, bodvar, laterThisSeason)],
  })
}

async function insertLastSeason() {
  await insertCollectedBoard(database, {
    generationId: await insertGeneration(database),
    bracket: 'Diamond+',
    players: [...crowd(5000, 300, bodvar, lastSeason), ...crowd(6000, 100, cassidy, beforeTheStart)],
  })
}

beforeAll(async () => {
  database = await createTestDatabase({
    label: 'statistics_season_legends',
    modules: [queueModule, playerModule, statisticsModule],
  })

  withoutStarts = await readSeasonLegends(database)

  await insertReset(database, { firstId: 100, day: '2026-03-25T15:00:00.000Z' })
  await insertReset(database, { firstId: 200, day: '2026-06-24T15:00:00.000Z' })
  await insertLadder(500)
  await insertCollectedPlayers()

  early = await readSeasonLegends(database)

  await insertRefreshedPlayers()
  await insertLastSeason()

  const full = await readSeasonLegends(database)

  if (!full) {
    throw new Error('no season legends')
  }

  answer = full
}, 60_000)

afterAll(async () => {
  await database?.drop()
}, 20_000)

describe('readSeasonLegends', () => {
  test('is null before any season start has been seen', () => {
    expect(withoutStarts).toBeNull()
  })

  test('names no legends while too few players were seen this season', () => {
    expect(early).toMatchObject({ season: 41, startsAt: seasonStart, legends: [] })
    expect(early?.scopes).toEqual([{ scope: 'all', players: 3 }])
  })

  test('counts each player once, from a refresh or a collected board, as last seen', () => {
    expect(seasonLegendsSchema.parse(answer)).toMatchObject({ season: 41, ratingFloor: 1680, gamesFloor: 10 })

    expect(answer.scopes).toEqual([
      { scope: 'all', players: 400 },
      { scope: 'EU', players: 400 },
    ])

    // 398 refreshed players on cassidy, one collected on bodvar and one on a legend we don't know
    expect(legend('cassidy').picks[0]?.share).toBeCloseTo(398 / 400, 10)
    expect(legend('bodvar').picks[0]?.share).toBeCloseTo(1 / 400, 10)
    expect(legend('bodvar')).toMatchObject({ games: 10, winRate: 0.6, winEdge: 0 })
  })

  test('leaves out a legend our game data does not know', () => {
    expect(answer.legends.map(({ legendNameKey }) => legendNameKey).sort()).toEqual(['bodvar', 'cassidy'])
  })

  test('compares with what was collected up to the reset', () => {
    expect(legend('bodvar').picks).toMatchObject([
      { scope: 'all', lastShare: 0.75 },
      { scope: 'EU', lastShare: 0.75 },
    ])

    expect(legend('cassidy').picks[0]?.lastShare).toBe(0.25)
  })
})

describe('statistics.seasonLegends', () => {
  test('answers the season legends and keeps them for a while', async () => {
    const { seasonLegends } = createStatisticsProcedures({ database, logger: silentLogger })

    expect(await call(seasonLegends, undefined, internalCaller)).toEqual(answer)

    await insertRefreshedPlayer(database, playing(9000, bodvar, thisSeason))

    expect(await call(seasonLegends, undefined, internalCaller)).toEqual(answer)
  })

  test('rejects callers from outside', async () => {
    const { seasonLegends } = createStatisticsProcedures({ database, logger: silentLogger })

    await expect(call(seasonLegends, undefined, outsideCaller)).rejects.toThrow()
  })
})

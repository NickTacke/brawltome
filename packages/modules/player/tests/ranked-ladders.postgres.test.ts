import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import type { RankedLadderContract } from '@brawltome/contracts'
import { ladderAnswerSchema, rankedLaddersSchema } from '@brawltome/contracts'
import type { TestDatabase } from '@brawltome/foundation/testing'
import { createTestDatabase, silentLogger } from '@brawltome/foundation/testing'
import { call } from '@orpc/server'
import { createInternalProcedures } from '../api/internal'
import { createLadderReader } from '../db/ladder/read-ladder'
import { readRankedLadders } from '../db/ladder/read-ladders'
import { createSeasonStartsReader } from '../db/ladder/read-season-starts'
import { playerTestModules } from './test-modules'

const lastStep = 229

const internalCaller = { context: { isInternalCaller: true } }
const outsideCaller = { context: { isInternalCaller: false } }

const seasonThirtyNine = { season: 39, startsAt: '1970-01-01T00:00:00.000Z' }
const season = { season: 40, startsAt: '2026-06-24T14:00:00.000Z' }
// two hours after the start, when the ladder no longer serves last season's standings
const ladderReset = '2026-06-24T16:00:00.000Z'
const beforeTheReset = '2026-06-24T15:59:59.000Z'
const thisSeason = '2026-07-01T12:00:00.000Z'

let database: TestDatabase
let ladders: RankedLadderContract[]

type Standing = { region?: string; rating: number; wins?: number; games?: number; observedAt?: string }

async function insertPlayer(
  table: 'leaderboard_ranked_observations' | 'leaderboard_solo_queue_observations',
  brawlhallaId: number,
  { region = 'EU', rating, wins = 5, games = 10, observedAt = thisSeason }: Standing,
) {
  await database.sql`
    INSERT INTO ${database.sql(`players.${table}`)}
      (brawlhalla_id, region, rating, peak_rating, tier, wins, games, observed_at)
    VALUES (${brawlhallaId}, ${region}, ${rating}, ${rating}, NULL, ${wins}, ${games}, ${observedAt})
  `
}

function ladder(mode: RankedLadderContract['mode'], region: RankedLadderContract['region']) {
  const found = ladders.find((candidate) => candidate.mode === mode && candidate.region === region)

  if (!found) {
    throw new Error(`no ${mode} ladder for ${region}`)
  }

  return found
}

// the steps somebody stands on, as [step, players, games, wins]
function filledSteps({ players, games, wins }: RankedLadderContract) {
  return players.flatMap((count, step) => (count > 0 ? [[step, count, games[step], wins[step]]] : []))
}

beforeAll(async () => {
  database = await createTestDatabase({ label: 'player_ranked_ladders', modules: playerTestModules })

  await insertPlayer('leaderboard_ranked_observations', 1, {
    rating: 1600,
    wins: 6,
    games: 10,
    observedAt: ladderReset,
  })

  await insertPlayer('leaderboard_ranked_observations', 2, { rating: 1609, wins: 20, games: 30 })
  await insertPlayer('leaderboard_ranked_observations', 3, { rating: 1610, wins: 7, games: 11 })
  await insertPlayer('leaderboard_ranked_observations', 4, { rating: 1600, region: 'BRZ', wins: 8, games: 12 })

  // past both ends of the ladder
  await insertPlayer('leaderboard_ranked_observations', 5, { rating: 150, region: 'AUS' })
  await insertPlayer('leaderboard_ranked_observations', 6, { rating: 200, region: 'AUS' })
  await insertPlayer('leaderboard_ranked_observations', 7, { rating: 2490, region: 'AUS' })
  await insertPlayer('leaderboard_ranked_observations', 8, { rating: 2806, region: 'AUS' })

  // last season's standing, a player without games, a region the site doesn't know, and a broken rating
  await insertPlayer('leaderboard_ranked_observations', 9, { rating: 2000, observedAt: beforeTheReset })
  await insertPlayer('leaderboard_ranked_observations', 10, { rating: 2000, wins: 0, games: 0 })
  await insertPlayer('leaderboard_ranked_observations', 11, { rating: 2000, region: 'MOON' })
  await insertPlayer('leaderboard_ranked_observations', 13, { rating: 2_000_000_000, region: 'SEA' })

  await insertPlayer('leaderboard_solo_queue_observations', 1, { rating: 1200, wins: 3, games: 15 })

  await database.sql`
    INSERT INTO players.leaderboard_team_observations
      (brawlhalla_id_one, brawlhalla_id_two, region, rating, peak_rating, tier, wins, games, observed_at)
    VALUES (1, 2, 'EU', 1800, 1800, NULL, 9, 13, ${thisSeason})
  `

  ladders = (await readRankedLadders(database, [seasonThirtyNine, season]))?.ladders ?? []
}, 30_000)

afterAll(async () => {
  await database?.drop()
})

describe('readRankedLadders', () => {
  test('counts players, games and wins per ten elo, each region on its own', () => {
    expect(filledSteps(ladder('1v1', 'EU'))).toEqual([
      [140, 2, 40, 26],
      [141, 1, 11, 7],
    ])

    expect(filledSteps(ladder('1v1', 'BRZ'))).toEqual([[140, 1, 12, 8]])
  })

  test('puts players past either end on the first and last step', () => {
    expect(filledSteps(ladder('1v1', 'AUS'))).toEqual([
      [0, 2, 20, 10],
      [lastStep, 2, 20, 10],
    ])
  })

  test('keeps the modes apart and counts a team once', () => {
    expect(filledSteps(ladder('2v2', 'EU'))).toEqual([[160, 1, 13, 9]])
    expect(filledSteps(ladder('solo2v2', 'EU'))).toEqual([[100, 1, 15, 3]])
  })

  test('answers every mode and region, also the ones nobody plays in yet', async () => {
    const laterSeason = { season: 41, startsAt: '2026-12-01T14:00:00.000Z' }
    const answer = await readRankedLadders(database, [seasonThirtyNine, season, laterSeason])

    expect(rankedLaddersSchema.parse(answer)).toMatchObject(laterSeason)
    expect(answer?.ladders).toHaveLength(27)
    expect(answer?.ladders.flatMap(filledSteps)).toEqual([])
  })

  test('is null before any season start has been seen, since any standing could be from an old season', async () => {
    expect(await readRankedLadders(database, [seasonThirtyNine])).toBeNull()
  })
})

describe('createLadderReader', () => {
  const seasons = async () => [seasonThirtyNine, season]

  async function regionOf(name: string) {
    const { ladders: regions } = await createLadderReader(database, seasons)('1v1')

    return regions.find(({ region }) => region === name)
  }

  test('answers every region and all of them together', async () => {
    const answer = await createLadderReader(database, seasons)('1v1')

    expect(ladderAnswerSchema.parse(answer)).toEqual(answer)
    expect(answer).toMatchObject({ season: 40, seasonStartedAt: season.startsAt, mode: '1v1' })
    expect(answer.ladders).toHaveLength(10)
  })

  test('adds up the players of every region at a rating', async () => {
    const all = await regionOf('all')

    expect(all?.players).toBe(8)

    expect(all?.steps.find(({ rating }) => rating === 1600)).toEqual({
      rating: 1600,
      players: 3,
      games: 52,
      wins: 34,
      topPercent: 75,
    })
  })

  test('keeps the ratings past the ends of the other ladders apart', async () => {
    const australia = await regionOf('AUS')
    const held = australia?.steps.filter(({ players }) => players > 0)

    expect(held?.map(({ rating, topPercent }) => [rating, topPercent])).toEqual([
      [150, 100],
      [200, 75],
      [2490, 50],
      [2800, 25],
    ])
  })

  test('counts once for callers close together', async () => {
    const read = createLadderReader(database, seasons)
    const [first, second] = await Promise.all([read('1v1'), read('1v1')])

    // the same object, so nothing was counted again
    expect(second).toBe(first)
    expect(await read('1v1')).toBe(first)
  })

  test('is empty before any season start has been seen', async () => {
    const answer = await createLadderReader(database, async () => [seasonThirtyNine])('1v1')

    expect(answer.ladders.every(({ players, steps }) => players === 0 && steps.length === 0)).toBe(true)
  })
})

// thirty players whose game counts fell on the reset day, which is how a season start is found
async function insertReset() {
  for (let brawlhallaId = 1000; brawlhallaId < 1030; brawlhallaId += 1) {
    await database.sql`
      INSERT INTO players.ranked_profiles
        (brawlhalla_id, player_name, checked_at, last_success_at, region, rating, peak_rating, tier, wins, games)
      VALUES (${brawlhallaId}, 'Reset Player', ${thisSeason}, ${thisSeason}, 'EU', 1500, 1500, 'Gold 1', 1, 2)
    `

    await database.sql`
      INSERT INTO players.ranked_rating_history (brawlhalla_id, rating, peak_rating, tier, wins, games, recorded_at)
      SELECT ${brawlhallaId}, 1500, 1500, 'Gold 1', 1, games, recorded_at::timestamptz
      FROM (VALUES (40, '2026-06-17T15:00:00.000Z'), (2, '2026-06-24T15:00:00.000Z')) AS points (games, recorded_at)
    `
  }
}

describe('player.rankedLadders', () => {
  beforeAll(insertReset)

  test("answers the detected season's ladders and keeps them for a while", async () => {
    const { rankedLadders } = createInternalProcedures(
      { database, logger: silentLogger },
      createSeasonStartsReader(database),
    )

    const first = await call(rankedLadders, undefined, internalCaller)

    expect(first).toEqual({ ...season, lowestRating: 200, ratingStep: 10, ladders })

    await insertPlayer('leaderboard_ranked_observations', 12, { rating: 1700 })

    expect(await call(rankedLadders, undefined, internalCaller)).toEqual(first)
  })

  test('rejects callers from outside', () => {
    const { rankedLadders } = createInternalProcedures(
      { database, logger: silentLogger },
      createSeasonStartsReader(database),
    )

    expect(call(rankedLadders, undefined, outsideCaller)).rejects.toThrow()
  })
})

import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import type { LadderModeContract } from '@brawltome/contracts'
import type { TestDatabase } from '@brawltome/foundation/testing'
import { captureStatements, createTestDatabase, genericPlanNodes } from '@brawltome/foundation/testing'
import { queueModule } from '@brawltome/queue'
import { createPlayerStandingsReader, playerModule } from '../index'
import { insertLeaderboardName, insertRefresh, insertSeasonStarts, ladderWriter, numbers } from './fixtures/standings'

const lastSeason = '2026-09-20T12:00:00.000Z'
const monday = '2026-10-05T12:00:00.000Z'
const tuesday = '2026-10-06T12:00:00.000Z'
const wednesday = '2026-10-07T12:00:00.000Z'
const thursday = '2026-10-08T12:00:00.000Z'

let database: TestDatabase
let ladder: ReturnType<typeof ladderWriter>

type HistoryOptions = { season?: number; since?: string; mode?: LadderModeContract }

async function historyOf(brawlhallaId: number, { since, ...options }: HistoryOptions = {}) {
  const reader = createPlayerStandingsReader(database)

  return reader.historyOf({ brawlhallaId, ...options, since: since === undefined ? undefined : new Date(since) })
}

async function insertRefreshPoint(brawlhallaId: number, at: string, games: number) {
  await database.sql`
    INSERT INTO players.ranked_rating_history (brawlhalla_id, rating, peak_rating, tier, wins, games, recorded_at)
    VALUES (${brawlhallaId}, 1900, 1950, 'Diamond', 2, ${games}, ${at})
  `
}

beforeAll(async () => {
  database = await createTestDatabase({ label: 'player_history', modules: [queueModule, playerModule] })
  ladder = ladderWriter(database)

  await insertSeasonStarts(database.sql)
}, 30_000)

afterAll(async () => {
  await database?.drop()
}, 20_000)

describe('historyOf', () => {
  test('has every ladder of the running season, oldest point first', async () => {
    await insertLeaderboardName(database.sql, 320, 'Lower id')

    await ladder.oneVsOne(lastSeason, 330, { games: 90 })
    await ladder.oneVsOne(monday, 330, { games: 20 })
    await ladder.oneVsOne(tuesday, 330, { games: 25, rating: 1830, region: 'US-E', tier: 'Platinum 3' })
    await ladder.team(monday, [330, 340], { rating: 1500 })
    await ladder.team(monday, [320, 330], { rating: 1900 })
    await ladder.team(lastSeason, [330, 350], { rating: 2500 })
    await ladder.soloTwoVsTwo(monday, 330, { games: 15 })
    await ladder.oneVsOne(monday, 331)
    await ladder.team(monday, [340, 350])

    const point = (at: string, changes: Parameters<typeof numbers>[0] = {}) => ({
      ...numbers(changes),
      at: new Date(at),
      source: 'ladder' as const,
    })

    expect(await historyOf(330)).toEqual({
      season: 41,
      ladders: [
        {
          mode: '1v1',
          partner: null,
          before: null,
          points: [
            point(monday, { games: 20 }),
            point(tuesday, { games: 25, rating: 1830, region: 'US-E', tier: 'Platinum 3' }),
          ],
        },
        {
          mode: '2v2',
          partner: { brawlhallaId: 320, name: 'Lower id' },
          before: null,
          points: [point(monday, { rating: 1900 })],
        },
        {
          mode: '2v2',
          partner: { brawlhallaId: 340, name: null },
          before: null,
          points: [point(monday, { rating: 1500 })],
        },
        { mode: 'solo2v2', partner: null, before: null, points: [point(monday, { games: 15 })] },
      ],
    })
  })

  test('has one entry for a player with only solo queue', async () => {
    await ladder.soloTwoVsTwo(monday, 401)

    expect((await historyOf(401)).ladders.map(({ mode, points }) => [mode, points.length])).toEqual([['solo2v2', 1]])
  })

  test('answers an older season with its own points only', async () => {
    await ladder.oneVsOne(lastSeason, 411, { games: 90 })
    await ladder.team(lastSeason, [411, 412], { games: 50 })
    await ladder.oneVsOne(monday, 411, { games: 12 })
    await ladder.team(monday, [411, 412], { games: 13 })

    const { season, ladders } = await historyOf(411, { season: 40 })

    expect(season).toBe(40)

    expect(ladders.map(({ mode, points }) => [mode, points.map(({ games }) => games)])).toEqual([
      ['1v1', [90]],
      ['2v2', [50]],
    ])

    expect(await historyOf(411, { season: 55 })).toEqual({ season: 55, ladders: [] })
  })

  test('leaves out an older answer the ladder repeated, and rows without a rating', async () => {
    await ladder.oneVsOne(monday, 413, { games: 23 })
    await ladder.oneVsOne(tuesday, 413, { games: 20 })
    await ladder.oneVsOne(wednesday, 413, { games: 23 })
    await ladder.oneVsOne(thursday, 413, { games: 25 })
    await ladder.soloTwoVsTwo(monday, 413, { rating: 0 })

    const { ladders } = await historyOf(413)

    expect(ladders.map(({ mode, points }) => [mode, points.map(({ games }) => games)])).toEqual([['1v1', [23, 23, 25]]])
  })

  test('has the point before since, and leaves out a ladder nothing happened on after it', async () => {
    await ladder.oneVsOne(monday, 421, { games: 20 })
    await ladder.oneVsOne(tuesday, 421, { games: 22 })
    await ladder.oneVsOne(wednesday, 421, { games: 25 })
    await ladder.soloTwoVsTwo(monday, 421)

    const { ladders } = await historyOf(421, { since: wednesday })

    expect(ladders).toHaveLength(1)
    expect(ladders[0]?.before).toMatchObject({ at: new Date(tuesday), games: 22 })
    expect(ladders[0]?.points.map(({ games }) => games)).toEqual([25])
  })

  test('never takes the point before since from another season', async () => {
    await ladder.oneVsOne(lastSeason, 422, { games: 90 })
    await ladder.oneVsOne(tuesday, 422, { games: 12 })

    expect((await historyOf(422, { since: monday })).ladders).toMatchObject([{ before: null, points: [{ games: 12 }] }])
  })

  test('adds the refreshes around the ladder points to 1v1', async () => {
    await insertRefresh(database.sql, { brawlhallaId: 431, seenAt: thursday })
    await insertRefreshPoint(431, lastSeason, 70)
    await insertRefreshPoint(431, '2026-10-03T12:00:00Z', 0)
    await insertRefreshPoint(431, '2026-10-04T12:00:00Z', 6)
    await ladder.oneVsOne(monday, 431, { games: 12 })
    await insertRefreshPoint(431, tuesday, 18)
    await ladder.oneVsOne(wednesday, 431, { games: 20 })
    // V0 repeats its answer from before the last games
    await insertRefreshPoint(431, '2026-10-07T12:10:00Z', 19)
    await insertRefreshPoint(431, thursday, 24)

    const gamesOf = async (options?: HistoryOptions) => {
      const [oneVsOne] = (await historyOf(431, options)).ladders

      return oneVsOne?.points.map(({ games, source, region }) => [games, source, region])
    }

    const afterTheLadder = [24, 'refresh', null]

    expect(await gamesOf()).toEqual([[6, 'refresh', null], [12, 'ladder', 'EU'], [20, 'ladder', 'EU'], afterTheLadder])

    // the ladder point after tuesday still rules that refresh out
    expect(await gamesOf({ since: tuesday })).toEqual([[20, 'ladder', 'EU'], afterTheLadder])
    expect(await gamesOf({ season: 40 })).toEqual([[70, 'refresh', null]])
  })
})

describe('the queries behind historyOf', () => {
  beforeAll(async () => {
    await database.sql`
      INSERT INTO players.standing_history
        (observed_at, brawlhalla_id_one, brawlhalla_id_two, rating, peak_rating, wins, games, mode, region, tier)
      SELECT ${monday}::timestamptz + hours * interval '1 hour', id, 0, 1500, 1500, 5, 10 + hours, '1v1', 'EU', 'Gold 1'
      FROM generate_series(10000, 14999) id, generate_series(1, 8) hours
    `

    await database.sql`
      INSERT INTO players.leaderboard_team_observations
        (brawlhalla_id_one, brawlhalla_id_two, region, rating, peak_rating, tier, wins, games, observed_at)
      SELECT id, id + step, 'EU', 1500, 1700, 'Gold 1', 5, 10, ${monday}
      FROM generate_series(10000, 14999) id, generate_series(1, 4) step
    `

    await database.sql`ANALYZE`
  }, 30_000)

  const statementsFor = async (mode?: LadderModeContract) => {
    const statements = await captureStatements(database.connectionString, (capturing) =>
      createPlayerStandingsReader(capturing).historyOf({ brawlhallaId: 12_000, mode }),
    )

    return {
      history: statements.filter((statement) => statement.includes('standing_history')),
      teams: statements.filter((statement) => statement.includes('leaderboard_team_observations')),
      refreshes: statements.filter((statement) => /FROM players.ranked_rating_history\s+WHERE/.test(statement)),
    }
  }

  test('reads the standing history once for all ladders, by its key on the generic plan', async () => {
    const { history, teams } = await statementsFor()

    expect(history).toHaveLength(1)
    expect(teams).toHaveLength(1)

    const nodes = (
      await Promise.all([...history, ...teams].map((statement) => genericPlanNodes(database.sql, statement)))
    ).flat()

    expect(nodes.filter((node) => node['Node Type'].includes('Seq Scan'))).toEqual([])

    expect(new Set(nodes.flatMap((node) => node['Index Name'] ?? []))).toEqual(
      new Set([
        'standing_history_pkey',
        'leaderboard_team_observations_pkey',
        'players_leaderboard_team_observations_second_player',
      ]),
    )
  })

  test.each([
    ['1v1', { teams: 0, refreshes: 1 }],
    ['2v2', { teams: 1, refreshes: 0 }],
    ['solo2v2', { teams: 0, refreshes: 0 }],
  ] as const)('reads only what a %s history needs', async (mode, { teams, refreshes }) => {
    const statements = await statementsFor(mode)

    expect(statements.history).toHaveLength(1)
    expect(statements.teams).toHaveLength(teams)
    expect(statements.refreshes).toHaveLength(refreshes)
  })
})

describe('historyOf with a mode', () => {
  test.each([
    ['1v1', ['1v1']],
    ['2v2', ['2v2', '2v2']],
    ['solo2v2', ['solo2v2']],
  ] as const)('has only the ladders of %s', async (mode, modes) => {
    await ladder.oneVsOne(monday, 441)
    await ladder.team(monday, [441, 442])
    await ladder.team(monday, [440, 441])
    await ladder.soloTwoVsTwo(monday, 441)

    expect((await historyOf(441, { mode })).ladders.map((history) => history.mode)).toEqual([...modes])
  })
})

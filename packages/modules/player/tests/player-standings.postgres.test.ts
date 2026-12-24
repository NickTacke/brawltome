import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import type { TestDatabase } from '@brawltome/foundation/testing'
import { captureStatements, createTestDatabase, genericPlanNodes } from '@brawltome/foundation/testing'
import { createPlayerStandingsReader, createPostgresPlayerReferences } from '../index'
import {
  insertAlias,
  insertCareerLegends,
  insertImportedNames,
  insertLeaderboardName,
  insertRefresh,
  insertSeasonStarts,
  ladderWriter,
  numbers,
} from './fixtures/standings'
import { playerTestModules } from './test-modules'

const lastSeason = '2026-09-20T12:00:00.000Z'
const monday = '2026-10-05T12:00:00.000Z'
const mondayTenPast = '2026-10-05T12:10:00.000Z'
const tuesday = '2026-10-06T12:00:00.000Z'

let database: TestDatabase
let ladder: ReturnType<typeof ladderWriter>

beforeAll(async () => {
  database = await createTestDatabase({ label: 'player_standings', modules: playerTestModules })
  ladder = ladderWriter(database)

  await insertSeasonStarts(database.sql)
}, 30_000)

afterAll(async () => {
  await database?.drop()
}, 20_000)

async function standingsOf(brawlhallaIds: number[]) {
  return (await createPlayerStandingsReader(database).standingsOf(brawlhallaIds)).players
}

async function playerOf(brawlhallaId: number) {
  const [player] = await standingsOf([brawlhallaId])

  if (!player) {
    throw new Error(`Expected player ${brawlhallaId} to be known`)
  }

  return player
}

describe('standingsOf', () => {
  test('answers the season running now', async () => {
    const reader = createPlayerStandingsReader(database)

    expect(await reader.currentSeason()).toBe(41)
    expect(await reader.standingsOf([])).toEqual({ season: 41, players: [] })
  })

  test('gives each mode the season we last saw it played in', async () => {
    await ladder.oneVsOne(lastSeason, 101, { rating: 1700 })
    await ladder.soloTwoVsTwo(monday, 101, { rating: 1600 })

    expect(await playerOf(101)).toEqual({
      brawlhallaId: 101,
      name: null,
      otherNames: [],
      mainLegendId: null,
      oneVsOne: { ...numbers({ rating: 1700 }), season: 40, seenAt: new Date(lastSeason) },
      twoVsTwo: [],
      soloTwoVsTwo: { ...numbers({ rating: 1600 }), season: 41, seenAt: new Date(monday) },
    })
  })

  test('takes the newer of the ladder and the last refresh in every mode', async () => {
    const pair: [number, number] = [111, 112]
    const ladderNumbers = { rating: 1700, games: 20 }
    const refreshNumbers = { rating: 1900, games: 30 }

    for (const id of [111, 121]) {
      const seenAt = id === 111 ? monday : tuesday

      await ladder.oneVsOne(seenAt, id, ladderNumbers)
      await ladder.soloTwoVsTwo(seenAt, id, ladderNumbers)
    }

    await ladder.team(monday, pair, ladderNumbers)
    await ladder.team(tuesday, [121, 122], ladderNumbers)

    for (const [id, team, seenAt] of [
      [111, pair, tuesday],
      [121, [121, 122], monday],
    ] as Array<[number, [number, number], string]>) {
      await insertRefresh(database.sql, {
        brawlhallaId: id,
        seenAt,
        oneVsOne: refreshNumbers,
        soloTwoVsTwo: refreshNumbers,
        teams: [{ pair: team, ...refreshNumbers }],
      })
    }

    const refreshedLast = { ...numbers(refreshNumbers), season: 41, seenAt: new Date(tuesday) }
    const onLadderLast = { ...numbers(ladderNumbers), season: 41, seenAt: new Date(tuesday) }

    expect(await playerOf(111)).toMatchObject({
      oneVsOne: refreshedLast,
      twoVsTwo: [refreshedLast],
      soloTwoVsTwo: refreshedLast,
    })

    expect(await playerOf(121)).toMatchObject({
      oneVsOne: onLadderLast,
      twoVsTwo: [onLadderLast],
      soloTwoVsTwo: onLadderLast,
    })
  })

  test('keeps the ladder over a refresh that repeats an older V0 answer', async () => {
    await ladder.oneVsOne(monday, 131, { rating: 2210, games: 44 })

    await insertRefresh(database.sql, {
      brawlhallaId: 131,
      seenAt: mondayTenPast,
      oneVsOne: { rating: 2190, games: 42 },
    })

    expect((await playerOf(131)).oneVsOne).toMatchObject({ rating: 2210, games: 44, seenAt: new Date(monday) })
  })

  test('has a player with too few games for the ladder from their refresh', async () => {
    await insertRefresh(database.sql, { brawlhallaId: 141, seenAt: monday, oneVsOne: { games: 4, wins: 3 } })

    expect(await playerOf(141)).toMatchObject({
      oneVsOne: { games: 4, season: 41, seenAt: new Date(monday) },
      twoVsTwo: [],
      soloTwoVsTwo: null,
    })
  })

  test('a refresh without games leaves the standing of last season', async () => {
    await ladder.oneVsOne(lastSeason, 142, { rating: 1750 })
    await insertRefresh(database.sql, { brawlhallaId: 142, seenAt: monday })

    expect((await playerOf(142)).oneVsOne).toMatchObject({ rating: 1750, season: 40 })
  })

  test('stays Valhallan after a refresh that says Diamond', async () => {
    await ladder.oneVsOne(monday, 151, { tier: 'Valhallan', games: 80 })
    await ladder.team(monday, [151, 152], { tier: 'Valhallan', games: 80 })

    await insertRefresh(database.sql, {
      brawlhallaId: 151,
      seenAt: tuesday,
      oneVsOne: { tier: 'Diamond', games: 85 },
      teams: [{ pair: [152, 151], tier: 'Diamond', games: 85 }],
    })

    expect(await playerOf(151)).toMatchObject({
      oneVsOne: { tier: 'Valhallan', games: 85 },
      twoVsTwo: [{ tier: 'Valhallan', games: 85 }],
    })
  })

  test('has the teams of the newest season only, whichever side the player is on', async () => {
    await insertLeaderboardName(database.sql, 160, 'Lower id')
    await insertLeaderboardName(database.sql, 170, 'Higher id')

    await ladder.team(monday, [160, 165], { rating: 1500 })
    await ladder.team(monday, [165, 170], { rating: 2000 })
    await ladder.team(monday, [165, 171], { rating: 1700 })
    await ladder.team(lastSeason, [165, 172], { rating: 2300 })

    expect((await playerOf(165)).twoVsTwo.map(({ partner, rating }) => [partner, rating])).toEqual([
      [{ brawlhallaId: 170, name: 'Higher id' }, 2000],
      [{ brawlhallaId: 171, name: null }, 1700],
      [{ brawlhallaId: 160, name: 'Lower id' }, 1500],
    ])

    expect((await playerOf(172)).twoVsTwo).toMatchObject([{ season: 40, partner: { brawlhallaId: 165 } }])
  })

  test('knows one team by both sources, whichever way round V0 lists it', async () => {
    await ladder.team(monday, [181, 182], { rating: 1700, games: 20 })

    await insertRefresh(database.sql, {
      brawlhallaId: 182,
      seenAt: tuesday,
      teams: [{ pair: [182, 181], rating: 1720, games: 21 }],
    })

    expect((await playerOf(182)).twoVsTwo).toMatchObject([{ rating: 1720, partner: { brawlhallaId: 181 } }])
    expect((await playerOf(181)).twoVsTwo).toMatchObject([{ rating: 1700, partner: { brawlhallaId: 182 } }])
  })

  test('names a player as the site does, and lists old names once and readable', async () => {
    await insertRefresh(database.sql, { brawlhallaId: 191, seenAt: monday, name: 'Jakeyy' })
    await insertLeaderboardName(database.sql, 191, 'JAKEYY')
    await insertAlias(database.sql, 191, 'jakey', '2026-09-01T00:00:00Z')
    await insertAlias(database.sql, 191, 'MÃ¼ller', '2026-08-01T00:00:00Z')
    await insertAlias(database.sql, 191, 'Müller', '2026-07-01T00:00:00Z')

    const player = await playerOf(191)
    const reference = await createPostgresPlayerReferences(database).byId(191)

    expect(player).toMatchObject({ name: 'Jakeyy', otherNames: ['jakey', 'Müller'] })
    expect(reference?.name).toBe('Jakeyy')
  })

  test('lists the names we saw ourselves before imported ones', async () => {
    await insertLeaderboardName(database.sql, 192, 'Now')
    await insertAlias(database.sql, 192, 'seen', '2025-01-01T00:00:00Z')
    await insertImportedNames(database.sql, 192, { alias: 'imported' })

    expect((await playerOf(192)).otherNames).toEqual(['seen', 'imported'])
  })

  test('takes the name of the first import when both have one', async () => {
    await insertImportedNames(database.sql, 193, { discovery: 'First', profile: 'Second' })
    await insertImportedNames(database.sql, 194, { profile: 'Second' })

    expect((await playerOf(193)).name).toBe('First')
    expect((await playerOf(194)).name).toBe('Second')
  })

  test('takes the main legend from ranked, then the career, then the import', async () => {
    const bodvar = { id: 3, nameKey: 'bodvar' }

    await insertRefresh(database.sql, { brawlhallaId: 211, seenAt: monday, name: 'Ranked', mainLegend: bodvar })
    await insertRefresh(database.sql, { brawlhallaId: 212, seenAt: monday, name: 'Career' })
    await insertCareerLegends(database.sql, 211, { 4: 900 })
    await insertCareerLegends(database.sql, 212, { 4: 100, 5: 900 })
    await insertImportedNames(database.sql, 212, { profile: 'Career', mainLegendId: 6 })
    await insertImportedNames(database.sql, 213, { profile: 'Import', mainLegendId: 6 })
    await insertImportedNames(database.sql, 214, { profile: 'Nothing' })

    const players = await standingsOf([211, 212, 213, 214])

    expect(players.map(({ mainLegendId }) => mainLegendId)).toEqual([3, 5, 6, null])
  })

  test('takes the first solo queue row of a refresh', async () => {
    await insertRefresh(database.sql, { brawlhallaId: 195, seenAt: monday, soloTwoVsTwo: { rating: 1500 } })

    await database.sql`
      INSERT INTO players.ranked_solo_queue (brawlhalla_id, ordinal, team_name, rating, peak_rating, tier, wins, games, region)
      VALUES (195, 1, 'Solo', 1900, 1900, 'Diamond', 20, 30, 'US-E')
    `

    expect((await playerOf(195)).soloTwoVsTwo).toMatchObject({ rating: 1500 })
  })

  test('answers in the order asked, once per id, without the ids we never saw', async () => {
    await insertLeaderboardName(database.sql, 201, 'Only a name')
    await ladder.oneVsOne(monday, 202)
    await insertRefresh(database.sql, { brawlhallaId: 203, seenAt: monday })

    const players = await standingsOf([202, 999_999, 201, 202, 203])

    expect(players.map(({ brawlhallaId, name }) => [brawlhallaId, name])).toEqual([
      [202, null],
      [201, 'Only a name'],
    ])
  })
})

describe('the queries behind standingsOf', () => {
  const manyIds = Array.from({ length: 100 }, (_, index) => 10_000 + index * 100)

  const statementsFor = (brawlhallaIds: number[]) =>
    captureStatements(database.connectionString, async (capturing) => {
      const reader = createPlayerStandingsReader(capturing)

      await reader.standingsOf(brawlhallaIds)
    })

  beforeAll(async () => {
    const { sql } = database

    for (const table of ['leaderboard_ranked_observations', 'leaderboard_solo_queue_observations']) {
      await sql`
        INSERT INTO ${sql(`players.${table}`)}
          (brawlhalla_id, region, rating, peak_rating, tier, wins, games, observed_at)
        SELECT id, 'EU', 1500, 1500, 'Gold 1', 5, 10, ${monday} FROM generate_series(10000, 29999) id
      `
    }

    await sql`
      INSERT INTO players.leaderboard_team_observations
        (brawlhalla_id_one, brawlhalla_id_two, region, rating, peak_rating, tier, wins, games, observed_at)
      SELECT id, id + step, 'EU', 1500 + step, 1700, 'Gold 1', 5, 10, ${monday}
      FROM generate_series(10000, 29999) id, generate_series(1, 2) step
    `

    await sql`ANALYZE`
  }, 30_000)

  test('reads a hundred players at once', async () => {
    const players = await standingsOf(manyIds)

    expect(players.map(({ brawlhallaId }) => brawlhallaId)).toEqual(manyIds)
    expect(players[0]?.twoVsTwo.map(({ partner }) => partner.brawlhallaId)).toEqual([10_002, 10_001])
    expect(players[99]?.twoVsTwo).toHaveLength(4)
  })

  test('sends as many for a hundred players as for one, in one read-only transaction', async () => {
    const forOne = await statementsFor(manyIds.slice(0, 1))
    const forMany = await statementsFor(manyIds)
    const inTransaction = forMany.slice(forMany.findIndex((statement) => statement.startsWith('begin')))

    expect(forMany).toHaveLength(forOne.length)
    expect(inTransaction.at(0)).toBe('begin isolation level repeatable read read only')
    expect(inTransaction.at(-1)).toBe('commit')
    expect(inTransaction).toHaveLength(7)
  })

  test('finds the ladder rows by index on the generic plan', async () => {
    const statements = await statementsFor(manyIds)
    const ladderStatement = statements.find((statement) => statement.includes('leaderboard_team_observations'))
    const nodes = await genericPlanNodes(database.sql, ladderStatement ?? '')

    expect(nodes.filter((node) => node['Node Type'].includes('Seq Scan'))).toEqual([])

    expect(new Set(nodes.flatMap((node) => node['Index Name'] ?? []))).toEqual(
      new Set([
        'leaderboard_ranked_observations_pkey',
        'leaderboard_solo_queue_observations_pkey',
        'leaderboard_team_observations_pkey',
        'players_leaderboard_team_observations_second_player',
      ]),
    )
  })
})

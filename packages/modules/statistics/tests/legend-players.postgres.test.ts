import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import type { TestDatabase } from '@brawltome/foundation/testing'
import { createTestDatabase } from '@brawltome/foundation/testing'
import type { LegendStanding } from '@brawltome/player'
import { insertCareerLegends, insertLeaderboardName, ladderWriter, playerTestModules } from '@brawltome/player/testing'
import { call } from '@orpc/server'
import { createStatisticsProcedures } from '../api/procedures'
import { statisticsModule } from '../index'
import { playerRuntime } from './player-runtime'
import { insertReset } from './season-legend-fixtures'

const ada = 14
const sentinel = 15
const wuShang = 29

const lastSeasonStart = '2026-06-24T14:00:00.000Z'
const seasonStart = '2026-09-23T14:00:00.000Z'
const lastSeason = '2026-07-10T12:00:00.000Z'
const october = '2026-10-05T12:00:00.000Z'
const laterInOctober = '2026-10-06T12:00:00.000Z'

const anna = 101
const bram = 102
const cleo = 103
const dirk = 104
const eva = 105
const finn = 106
const gwen = 107
const hugo = 108

const internalCaller = { context: { isInternalCaller: true } }

type Played = Pick<LegendStanding, 'legendId' | 'rating'> & Partial<LegendStanding>
type Look = { id: number; own: number; region?: string; seenAt?: string; legends: Played[] }

let database: TestDatabase

function legendRows(legends: Played[]) {
  return legends.map((legend) => ({ peakRating: legend.rating + 10, wins: 12, games: 20, ...legend }))
}

async function insertStoredLook({ id, own, region = 'EU', seenAt = october, legends }: Look, startsAt = seasonStart) {
  await database.sql`
    INSERT INTO statistics.season_picks
      (season_starts_at, brawlhalla_id, region, checked_at, observed_at, rating, legends)
    VALUES (${startsAt}, ${id}, ${region}, ${seenAt}, ${seenAt}, ${own}, ${database.sql.json(legendRows(legends))})
  `
}

async function insertRefreshedLook({ id, own, region = 'EU', seenAt = october, legends }: Look) {
  await database.sql`
    INSERT INTO players.ranked_profiles
      (brawlhalla_id, player_name, checked_at, last_success_at, region, rating, peak_rating, tier, wins, games)
    VALUES (${id}, 'Refreshed', ${seenAt}, ${seenAt}, ${region}, ${own}, ${own}, 'Diamond', 30, 50)
  `

  for (const [ordinal, { legendId, rating, peakRating, wins, games }] of legendRows(legends).entries()) {
    await database.sql`
      INSERT INTO players.ranked_legends
        (brawlhalla_id, ordinal, legend_id, legend_name_key, rating, peak_rating, tier, wins, games)
      VALUES (${id}, ${ordinal}, ${legendId}, 'legend', ${rating}, ${peakRating}, 'Diamond', ${wins}, ${games})
    `
  }
}

async function boardOf(legend: string, input: { region?: 'EU' | 'US-E'; page?: number } = {}) {
  const { legendPlayers } = createStatisticsProcedures(playerRuntime(database))

  return call(legendPlayers, { legend, ...input }, internalCaller)
}

async function foundOn(legend: string, text: string, region?: 'EU' | 'US-E') {
  const { legendPlayersFind } = createStatisticsProcedures(playerRuntime(database))
  const rows = await call(legendPlayersFind, { legend, text, region }, internalCaller)

  return rows.map(({ place, player }) => [place, player.brawlhallaId])
}

async function legendPlacesOf(id: number) {
  const { playerLegendPlaces } = createStatisticsProcedures(playerRuntime(database))

  return call(playerLegendPlaces, { id }, internalCaller)
}

async function placesOf(...input: Parameters<typeof boardOf>) {
  const { standings } = await boardOf(...input)

  return standings.map(({ place, player, rating }) => [place, player.brawlhallaId, rating])
}

beforeAll(async () => {
  database = await createTestDatabase({
    label: 'statistics_legend_players',
    modules: [...playerTestModules, statisticsModule],
  })

  const { sql } = database

  await insertReset(database, { firstId: 1000, day: '2026-06-24T15:00:00.000Z' })
  await insertReset(database, { firstId: 2000, day: '2026-09-23T15:00:00.000Z' })

  await insertLeaderboardName(sql, anna, 'Anna')
  // over their career they played another one most
  await insertCareerLegends(sql, anna, { [wuShang]: 900 })
  await sql`UPDATE players.career_profiles SET guild_id = 7, guild_name = 'Sovrani' WHERE brawlhalla_id = ${anna}`
  await ladderWriter(database).oneVsOne(october, anna, { rating: 2110, tier: 'Diamond' })
  await ladderWriter(database).oneVsOne(lastSeason, bram, { rating: 2300, tier: 'Diamond' })

  await insertStoredLook({
    id: anna,
    own: 2100,
    legends: [
      { legendId: ada, rating: 2050, peakRating: 2075, wins: 40, games: 60 },
      { legendId: sentinel, rating: 1810 },
    ],
  })

  await insertStoredLook({
    id: bram,
    own: 1950,
    region: 'US-E',
    legends: [
      { legendId: ada, rating: 1800, games: 10, wins: 5 },
      { legendId: sentinel, rating: 1700, games: 90 },
    ],
  })

  // one Elo and one game short
  await insertStoredLook({ id: cleo, own: 1900, legends: [{ legendId: ada, rating: 1799 }] })
  await insertStoredLook({ id: dirk, own: 1900, legends: [{ legendId: ada, rating: 1880, games: 9, wins: 5 }] })

  // the refresh is newer, and says they dropped below the board
  await insertStoredLook({ id: eva, own: 1990, legends: [{ legendId: ada, rating: 1980 }] })
  await insertRefreshedLook({ id: eva, own: 1790, seenAt: laterInOctober, legends: [{ legendId: ada, rating: 1780 }] })

  // only known by a refresh, and one from last season
  await insertRefreshedLook({ id: finn, own: 1910, legends: [{ legendId: ada, rating: 1900 }] })
  await insertRefreshedLook({ id: gwen, own: 2400, seenAt: lastSeason, legends: [{ legendId: ada, rating: 2400 }] })

  await insertStoredLook(
    { id: gwen, own: 2400, seenAt: lastSeason, legends: [{ legendId: ada, rating: 2400 }] },
    lastSeasonStart,
  )

  // on the start day the game still answered with last season's numbers for a while
  await insertRefreshedLook({
    id: hugo,
    own: 2500,
    seenAt: '2026-09-23T14:55:00.000Z',
    legends: [{ legendId: ada, rating: 2450 }],
  })

  // from before ratings were kept
  await sql`
    INSERT INTO statistics.season_picks
      (season_starts_at, brawlhalla_id, region, checked_at, observed_at, rating, legends)
    VALUES (${seasonStart}, 109, 'EU', ${october}, ${october}, 2500,
      ${sql.json([{ legendId: ada, games: 50, wins: 30 }])})
  `
}, 30_000)

afterAll(async () => {
  await database?.drop()
}, 20_000)

describe("a legend's best players", () => {
  test('are those from 1800 Elo and 10 games on it this season, by their newest look', async () => {
    expect(await placesOf('ada')).toEqual([
      [1, anna, 2050],
      [2, finn, 1900],
      [3, bram, 1800],
    ])

    expect(await placesOf('sentinel')).toEqual([[1, anna, 1810]])
  })

  test('have places of their own in a region', async () => {
    expect(await placesOf('ada', { region: 'US-E' })).toEqual([[1, bram, 1800]])
  })

  test('come with who they are and what we saw', async () => {
    const { standings, ...board } = await boardOf('Ada')

    expect(board).toEqual({
      season: 41,
      seasonStartedAt: seasonStart,
      legend: { id: ada, name: 'Ada' },
      region: 'all',
      players: 3,
      page: 1,
      pages: 1,
    })

    expect(standings[0]).toEqual({
      place: 1,
      player: {
        brawlhallaId: anna,
        name: 'Anna',
        mainLegend: { id: ada, name: 'Ada' },
        guild: { id: 7, name: 'Sovrani' },
      },
      region: 'EU',
      rating: 2050,
      peakRating: 2075,
      wins: 40,
      games: 60,
      oneVsOne: { rating: 2100, tier: 'Diamond' },
      seenAt: october,
    })
  })

  test('have their most played legend as their main, also when it is below the board, and no tier of an earlier season', async () => {
    const { standings } = await boardOf('ada', { region: 'US-E' })

    expect(standings[0]).toMatchObject({
      player: { name: null, mainLegend: { id: sentinel }, guild: null },
      oneVsOne: { rating: 1950, tier: null },
    })
  })

  test('are nobody on a page past the last, or on a legend nobody plays', async () => {
    expect(await boardOf('ada', { page: 2 })).toMatchObject({ players: 3, page: 2, pages: 1, standings: [] })
    expect(await boardOf('kor')).toMatchObject({ players: 0, pages: 0, standings: [] })
  })

  test('can be searched by name, place and Elo', async () => {
    expect(await foundOn('ada', 'ann')).toEqual([[1, anna]])
    expect(await foundOn('ada', '#3')).toEqual([[3, bram]])
    expect(await foundOn('ada', '2000')).toEqual([[2, finn]])
    expect(await foundOn('ada', '1', 'US-E')).toEqual([[1, bram]])
    expect(await foundOn('sentinel', 'refreshed')).toEqual([])
  })

  test('are not found for a legend that does not exist', async () => {
    await expect(boardOf('goku')).rejects.toMatchObject({ code: 'LEGEND_NOT_FOUND', status: 404 })
    await expect(foundOn('goku', 'anna')).rejects.toMatchObject({ code: 'LEGEND_NOT_FOUND', status: 404 })
  })
})

describe("a player's places on the legend boards", () => {
  test('are on every board they are on, best first, with what we saw', async () => {
    expect(await legendPlacesOf(anna)).toEqual({
      season: 41,
      seasonStartedAt: seasonStart,
      places: [
        {
          legend: { id: ada, name: 'Ada' },
          region: 'EU',
          rank: { region: 1, global: 1 },
          rating: 2050,
          peakRating: 2075,
          tier: 'Diamond',
          wins: 40,
          games: 60,
          seenAt: october,
        },
        {
          legend: { id: sentinel, name: 'Sentinel' },
          region: 'EU',
          rank: { region: 1, global: 1 },
          rating: 1810,
          peakRating: 1820,
          tier: 'Platinum 3',
          wins: 12,
          games: 20,
          seenAt: october,
        },
      ],
    })
  })

  test('count the region and all regions apart', async () => {
    const { places } = await legendPlacesOf(bram)

    expect(places.map(({ legend, rank }) => [legend.name, rank])).toEqual([['Ada', { region: 1, global: 3 }]])
  })

  test('are none for a player on no board, and an error for one we never saw', async () => {
    expect((await legendPlacesOf(eva)).places).toEqual([])
    await expect(legendPlacesOf(999)).rejects.toMatchObject({ code: 'PLAYER_NOT_FOUND', status: 404 })
  })
})

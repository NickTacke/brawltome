import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { createSiteKey } from '@brawltome/api-keys'
import type { LegendPlayersContract } from '@brawltome/contracts'
import { legendPlayersAnswerSchema } from '@brawltome/contracts'
import type { TestDatabase } from '@brawltome/foundation/testing'
import { createTestDatabase, silentLogger } from '@brawltome/foundation/testing'
import type { PlayerRuntime } from '@brawltome/player'
import { insertSeasonStarts, ladderWriter, playerTestModules } from '@brawltome/player/testing'
import { rankingModule, readBoardPlaces } from '@brawltome/ranking'
import { statisticsModule } from '@brawltome/statistics'
import type { Hono } from 'hono'
import { createOrpcRouter } from '../src/orpc/router'
import { publishBoards } from './fixtures/boards'
import { createRouterApp } from './fixtures/router-app'

const connectionString = process.env.DATABASE_URL
const ada = 14
const firstPlayer = 101
const october = '2026-10-05T12:00:00.000Z'

describe.skipIf(!connectionString)('GET /v1/legends/{legend}/players', () => {
  let database: TestDatabase
  let app: Hono
  let key: string

  function createApp() {
    const runtime: PlayerRuntime = {
      database,
      logger: silentLogger,
      apiKeys: { admitClient: async () => ({ outcome: 'admitted' }), usageReaders: [] },
      player: {
        readBoardPlaces: (players) => readBoardPlaces(database.sql, players),
        searchPlayers: async () => [],
      },
    }

    return createRouterApp({
      router: createOrpcRouter([statisticsModule], runtime, {}),
      internalSecret: 'orpc-legend-players-test-secret',
    })
  }

  // 51 players, so the last one is alone on the second page
  async function seedBoard() {
    const { sql } = database

    await insertSeasonStarts(sql)
    await ladderWriter(database).oneVsOne(october, firstPlayer, { rating: 2500, tier: 'Diamond' })

    await publishBoards(database, '1v1', {
      all: [{ id: firstPlayer, region: 'EU', rating: 2500, tier: 'Valhallan' }],
      EU: [{ id: firstPlayer, region: 'EU', rating: 2500, tier: 'Valhallan' }],
    })

    await sql`
      INSERT INTO statistics.season_picks
        (season_starts_at, brawlhalla_id, region, checked_at, observed_at, rating, legends)
      SELECT '2026-09-23T14:00:00Z', id, 'EU', ${october}, ${october}, 2500,
             jsonb_build_array(jsonb_build_object(
               'legendId', ${ada}::int, 'rating', 2400 - id, 'peakRating', 2400, 'wins', 12, 'games', 20))
      FROM generate_series(${firstPlayer}::int, ${firstPlayer + 50}::int) AS id
    `
  }

  beforeAll(async () => {
    database = await createTestDatabase({
      label: 'orpc_legend_players',
      modules: [...playerTestModules, rankingModule, statisticsModule],
    })

    await seedBoard()

    const site = await database.sql.begin((transaction) =>
      createSiteKey(transaction, { site: 'partner', requestLimitPerWindow: 100 }),
    )

    key = site.key
    app = createApp()
  }, 30_000)

  afterAll(async () => {
    await database?.drop()
  }, 20_000)

  function get(path: string, headers: Record<string, string> = { authorization: `Bearer ${key}` }) {
    return app.fetch(new Request(`http://api.test/v1/legends${path}`, { headers }))
  }

  async function answerOf(path: string): Promise<LegendPlayersContract> {
    const response = await get(path)

    expect(response.status).toBe(200)

    return (await response.json()) as LegendPlayersContract
  }

  test('answers a key what the schema says, with Valhallan from the boards', async () => {
    const answer = await answerOf('/ada/players')

    expect(legendPlayersAnswerSchema.parse(answer)).toEqual(answer)
    expect(answer).toMatchObject({ players: 51, page: 1, pages: 2 })
    expect(answer.standings).toHaveLength(50)
    expect(answer.standings[0]).toMatchObject({ place: 1, oneVsOne: { rating: 2500, tier: 'Valhallan' } })
  })

  test('reads the region and the page from the address', async () => {
    const { standings, region } = await answerOf('/ada/players?region=EU&page=2')

    expect(region).toBe('EU')
    expect(standings.map(({ place, player }) => [place, player.brawlhallaId])).toEqual([[51, firstPlayer + 50]])
    expect((await answerOf('/ada/players?region=US-E')).players).toBe(0)
  })

  test.each([String(ada), 'ADA', 'ada'])('knows Ada as %s', async (text) => {
    expect((await answerOf(`/${text}/players`)).legend).toEqual({ id: ada, name: 'Ada' })
  })

  test('refuses a request without a key', async () => {
    expect((await get('/ada/players', {})).status).toBe(401)
  })

  test('keeps the search of a board to our own site', async () => {
    const siteHeaders = { 'x-internal-secret': 'orpc-legend-players-test-secret' }

    expect((await get('/ada/players/find?text=1', siteHeaders)).status).toBe(200)
    expect((await get('/ada/players/find?text=1')).status).toBe(403)
  })

  const regionMessage = 'region has to be all or one of US-E, US-W, EU, SEA, AUS, BRZ, JPN, ME, SA'
  const pageMessage = 'page has to be a whole number from 1 to 500'

  test.each([
    ['/ada/players?region=eu', 400, 'INVALID_REQUEST', regionMessage],
    ['/ada/players?page=0', 400, 'INVALID_REQUEST', pageMessage],
    ['/ada/players?page=two&region=eu', 400, 'INVALID_REQUEST', `${regionMessage}. ${pageMessage}`],
    [
      `/${'a'.repeat(51)}/players`,
      400,
      'INVALID_REQUEST',
      'legend has to be the name or id of a legend, like ada or 14',
    ],
    ['/goku/players', 404, 'LEGEND_NOT_FOUND', 'No legend has this name or id'],
  ])('says what %s got wrong', async (path, status, code, message) => {
    const response = await get(path)

    expect(response.status).toBe(status)
    expect(await response.json()).toMatchObject({ code, message })
  })
})

import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'bun:test'
import type { ApiClientAdmission } from '@brawltome/api-keys'
import { createSiteKey, revokeSiteKey } from '@brawltome/api-keys'
import type { LadderAnswerContract, PlayerContract, PlayerHistoryContract } from '@brawltome/contracts'
import {
  ladderAnswerSchema,
  playerAnswerSchema,
  playerHistorySchema,
  playerSearchAnswerSchema,
  playersAnswerSchema,
} from '@brawltome/contracts'
import { createPostgresDiscovery, discoveryModule } from '@brawltome/discovery'
import type { Database } from '@brawltome/foundation'
import type { TestDatabase } from '@brawltome/foundation/testing'
import { captureStatements, createTestDatabase, silentLogger } from '@brawltome/foundation/testing'
import type { PlayerRuntime } from '@brawltome/player'
import { createPostgresPlayerDiscoverySource, playerModule } from '@brawltome/player'
import {
  insertAlias,
  insertCareerLegends,
  insertLeaderboardName,
  insertSeasonStarts,
  ladderWriter,
  playerTestModules,
} from '@brawltome/player/testing'
import { rankingModule, readBoardPlaces } from '@brawltome/ranking'
import { createTelemetry } from '@brawltome/telemetry'
import { Hono } from 'hono'
import { createOrpcRoutes } from '../src/orpc/mount'
import { createOrpcRouter } from '../src/orpc/router'
import { publishBoards } from './fixtures/boards'

const connectionString = process.env.DATABASE_URL
const secret = 'orpc-public-players-test-secret'

// season 41 of the fixture's seasons runs from september on
const lastSeason = '2026-09-20T12:00:00.000Z'
const october = '2026-10-05T12:00:00.000Z'

// sessions exist for changes seen after 20:08 on this day
const beforeSessions = '2026-12-23T18:00:00.000Z'
const evening = ['2026-12-23T20:30:00.000Z', '2026-12-23T21:15:00.000Z'] as const

const anna = 101
const bram = 102
const cleo = 103
const nameless = 104
const lastSeasonPlayer = 105
const unknown = 999

type ErrorBody = { code: string; message: string; data?: { retryAfterSeconds: number } }

const endpoints = [
  { name: 'one player', path: `/players/${anna}`, schema: playerAnswerSchema },
  { name: 'many players', path: `/players?ids=${anna},${bram}`, schema: playersAnswerSchema },
  { name: 'the search', path: '/players/search?query=anna', schema: playerSearchAnswerSchema },
  { name: 'the history', path: `/players/${anna}/history`, schema: playerHistorySchema },
  { name: 'a ladder', path: '/ladders/1v1', schema: ladderAnswerSchema },
]

describe.skipIf(!connectionString)('the public player endpoints over /v1', () => {
  let database: TestDatabase
  let app: Hono
  let key: string
  let admission: ApiClientAdmission
  let countedRequests: number

  function createApp(client: Database, searchPlayers?: PlayerRuntime['player']['searchPlayers']) {
    const discovery = createPostgresDiscovery(client)

    const runtime: PlayerRuntime = {
      database: client,
      logger: silentLogger,
      apiKeys: {
        admitClient: async () => {
          countedRequests += 1

          return admission
        },
        usageReaders: [],
      },
      player: {
        readBoardPlaces: (players) => readBoardPlaces(client.sql, players),
        searchPlayers: searchPlayers ?? (async (query) => (await discovery.search(query)).players),
      },
    }

    const routes = createOrpcRoutes({
      telemetry: createTelemetry({ service: 'api', drainIntervalMs: 0 }),
      router: createOrpcRouter([playerModule], runtime, {}),
      internalSecret: secret,
    })

    return new Hono().route('/', routes)
  }

  async function seedPlayers() {
    const { sql } = database
    const ladder = ladderWriter(database)

    await insertSeasonStarts(sql)
    await insertLeaderboardName(sql, anna, 'Anna')
    await insertLeaderboardName(sql, bram, 'Bram')
    await insertLeaderboardName(sql, cleo, 'Cleo')
    await insertLeaderboardName(sql, lastSeasonPlayer, 'Dirk')
    await insertCareerLegends(sql, anna, { 29: 900 })
    await insertAlias(sql, bram, 'Annabel')
    // the game's API encoded this one twice
    await insertAlias(sql, cleo, 'ZoÃ«')

    await ladder.oneVsOne(lastSeason, anna, { rating: 2400, games: 200 })

    await ladder.oneVsOne(beforeSessions, anna, {
      rating: 2500,
      peakRating: 2510,
      tier: 'Diamond',
      wins: 30,
      games: 40,
    })

    await ladder.oneVsOne(evening[0], anna, { rating: 2520, peakRating: 2520, tier: 'Diamond', wins: 32, games: 43 })
    await ladder.oneVsOne(evening[1], anna, { rating: 2530, peakRating: 2530, tier: 'Diamond', wins: 34, games: 46 })

    await ladder.team(october, [anna, nameless], { rating: 2300, tier: 'Diamond' })
    await ladder.team(october, [anna, bram], { rating: 2100, tier: 'Diamond' })
    await ladder.soloTwoVsTwo(october, anna, { rating: 1900 })
    await ladder.oneVsOne(october, bram, { rating: 1500, tier: 'Gold 3' })
    await ladder.oneVsOne(lastSeason, lastSeasonPlayer, { rating: 2700, tier: 'Diamond' })

    // the older player is still on a board of the first hours of a season
    await publishBoards(database, '1v1', {
      all: [
        { id: lastSeasonPlayer, region: 'EU', rating: 2700, tier: 'Valhallan' },
        { id: anna, region: 'EU', rating: 2530, tier: 'Valhallan' },
      ],
      EU: [{ id: anna, region: 'EU', rating: 2530, tier: 'Valhallan' }],
    })

    await publishBoards(database, '2v2', {
      all: [{ id: anna, teammateId: nameless, region: 'EU', rating: 2300, tier: 'Valhallan' }],
    })

    await createPostgresDiscovery(database).rebuildPlayersFrom(createPostgresPlayerDiscoverySource(database))
  }

  beforeAll(async () => {
    database = await createTestDatabase({
      label: 'orpc_public_players',
      modules: [...playerTestModules, rankingModule, discoveryModule],
    })

    await seedPlayers()

    const site = await database.sql.begin((transaction) =>
      createSiteKey(transaction, { site: 'partner', requestLimitPerWindow: 100 }),
    )

    key = site.key
    app = createApp(database)
  }, 30_000)

  afterAll(async () => {
    await database?.drop()
  }, 20_000)

  beforeEach(() => {
    admission = { outcome: 'admitted' }
    countedRequests = 0
  })

  function get(path: string, headers: Record<string, string> = { authorization: `Bearer ${key}` }) {
    return app.fetch(new Request(`http://api.test/v1${path}`, { headers }))
  }

  async function answerOf<Answer>(path: string): Promise<Answer> {
    const response = await get(path)

    expect(response.status).toBe(200)

    return (await response.json()) as Answer
  }

  async function errorOf(path: string, headers?: Record<string, string>) {
    const response = await get(path, headers)
    const { code, message } = (await response.json()) as ErrorBody

    return { status: response.status, code, message }
  }

  async function playerOf(id: number): Promise<PlayerContract> {
    const { player } = await answerOf<{ player: PlayerContract }>(`/players/${id}`)

    return player
  }

  async function playersOf(path: string): Promise<Array<PlayerContract & { matchedName?: string | null }>> {
    const { players } = await answerOf<{ players: PlayerContract[] }>(path)

    return players
  }

  const historyOf = (query: string) => answerOf<PlayerHistoryContract>(`/players/${anna}/history${query}`)

  describe.each(endpoints)('$name', ({ path, schema }) => {
    test('answers a key what the schema says, and counts the request', async () => {
      const answer = await answerOf(path)

      expect(schema.parse(answer)).toEqual(answer as never)
      expect(countedRequests).toBe(1)
    })

    test('answers our own site the same without counting it', async () => {
      const response = await get(path, { 'x-internal-secret': secret })

      expect(response.status).toBe(200)
      expect(countedRequests).toBe(0)
      expect(await response.json()).toEqual(await answerOf(path))
    })

    test('refuses a wrong secret, also next to a good key', async () => {
      const refusal = { status: 401, code: 'UNAUTHORIZED', message: 'The secret in x-internal-secret is wrong' }
      const wrongSecret = { 'x-internal-secret': `${secret}-wrong` }

      expect(await errorOf(path, wrongSecret)).toEqual(refusal)
      expect(await errorOf(path, { ...wrongSecret, authorization: `Bearer ${key}` })).toEqual(refusal)
    })

    test('refuses a request without a key', async () => {
      expect(await errorOf(path, {})).toEqual({
        status: 401,
        code: 'UNAUTHORIZED',
        message: 'Send your key in the header Authorization: Bearer <key>',
      })
    })

    test('refuses a key that is over its limit', async () => {
      admission = { outcome: 'rate-limited', retryAfterSeconds: 42 }

      const response = await get(path)

      expect(response.status).toBe(429)
      expect(await response.json()).toMatchObject({ code: 'RATE_LIMITED', data: { retryAfterSeconds: 42 } })
    })
  })

  test('refuses a revoked key', async () => {
    const revoked = await database.sql.begin((transaction) =>
      createSiteKey(transaction, { site: 'gone', requestLimitPerWindow: 100 }),
    )

    await revokeSiteKey(database.sql, 'gone')

    const { status } = await errorOf(`/players/${anna}`, { authorization: `Bearer ${revoked.key}` })

    expect(status).toBe(401)
  })

  const manyIds = Array.from({ length: 101 }, (_, index) => index + 1).join(',')
  const idMessage = 'id has to be a Brawlhalla id, like 58996266'
  const idsMessage = 'ids has to be 1 to 100 Brawlhalla ids with commas between them, like 58996266,2752696'
  const queryMessage = 'query has to be 2 to 100 characters'
  const seasonMessage = 'season has to be a whole number, 40 or later'
  const sinceMessage = 'since has to be an ISO time, like 2026-12-23T20:15:00Z'
  const modeMessage = 'mode has to be 1v1, 2v2 or solo2v2'

  const regionMessage = 'region has to be all or one of US-E, US-W, EU, SEA, AUS, BRZ, JPN, ME, SA'

  test.each([
    ['/players/jakeyy', idMessage],
    ['/players/0', idMessage],
    ['/players/99999999999', idMessage],
    ['/players', idsMessage],
    ['/players?ids=', idsMessage],
    ['/players?ids=1,two', idsMessage],
    ['/players?ids=1,,2', idsMessage],
    ['/players?ids=1&ids=2', idsMessage],
    ['/players?ids=0', idsMessage],
    [`/players?ids=${manyIds}`, idsMessage],
    ['/players/search', queryMessage],
    ['/players/search?query=a', queryMessage],
    ['/players/search?query=%20a%20', queryMessage],
    [`/players/search?query=${'a'.repeat(101)}`, queryMessage],
    ['/players/jakeyy/history', idMessage],
    [`/players/${anna}/history?season=39`, seasonMessage],
    [`/players/${anna}/history?season=last`, seasonMessage],
    [`/players/${anna}/history?since=yesterday`, sinceMessage],
    [`/players/${anna}/history?since=2026-12-23`, sinceMessage],
    [`/players/${anna}/history?mode=3v3`, modeMessage],
    ['/ladders/3v3', modeMessage],
    ['/ladders/1v1?region=eu', regionMessage],
    [`/players/${anna}/history?season=1&mode=3v3`, `${seasonMessage}. ${modeMessage}`],
  ])('says what %s got wrong', async (path, message) => {
    expect(await errorOf(path)).toEqual({ status: 400, code: 'INVALID_REQUEST', message })
  })

  test('checks the key before the input', async () => {
    expect((await errorOf('/players/jakeyy', {})).status).toBe(401)
  })

  test('has a 404 for a player we never saw, and for their history', async () => {
    const notFound = { status: 404, code: 'PLAYER_NOT_FOUND', message: 'We never saw a player with this id' }

    expect(await errorOf(`/players/${unknown}`)).toEqual(notFound)
    expect(await errorOf(`/players/${unknown}/history`)).toEqual(notFound)
  })

  describe('a ladder', () => {
    const ladderOf = (path: string) => answerOf<LadderAnswerContract>(`/ladders/${path}`)

    const filled = ({ ladders }: LadderAnswerContract) =>
      ladders.filter(({ players }) => players > 0).map(({ region, players }) => [region, players])

    test("counts this season's standings, each region on its own", async () => {
      const ladder = await ladderOf('1v1')

      expect(ladder).toMatchObject({ season: 41, mode: '1v1' })
      expect(ladder.ladders).toHaveLength(9)
      expect(filled(ladder)).toEqual([['EU', 2]])
    })

    test('has one region, or all of them together', async () => {
      const [eu] = (await ladderOf('1v1?region=EU')).ladders
      const all = await ladderOf('1v1?region=all')

      expect(eu?.steps[0]).toMatchObject({ rating: 1500, players: 1, topPercent: 100 })
      expect(eu?.steps.at(-1)).toMatchObject({ rating: 2490, players: 1, games: 46, wins: 34, topPercent: 50 })
      expect(all.ladders).toEqual([{ ...eu, region: 'all' }] as never)
    })

    test('counts teams in 2v2, and players who queue alone apart', async () => {
      expect(filled(await ladderOf('2v2'))).toEqual([['EU', 2]])
      expect(filled(await ladderOf('solo2v2'))).toEqual([['EU', 1]])
    })
  })

  test('has the standing of every mode, with Valhallan from the boards', async () => {
    const { season, player } = await answerOf<{ season: number; player: PlayerContract }>(`/players/${anna}`)

    expect(season).toBe(41)

    expect(player).toEqual({
      brawlhallaId: anna,
      name: 'Anna',
      otherNames: [],
      mainLegend: { id: 29, name: 'Wu Shang' },
      ranked: {
        oneVsOne: {
          season: 41,
          region: 'EU',
          rating: 2530,
          peakRating: 2530,
          tier: 'Valhallan',
          wins: 34,
          games: 46,
          seenAt: evening[1],
          rank: { region: 1, global: 2 },
        },
        twoVsTwo: [
          {
            partner: { brawlhallaId: nameless, name: null },
            season: 41,
            region: 'EU',
            rating: 2300,
            peakRating: 1850,
            tier: 'Valhallan',
            wins: 12,
            games: 20,
            seenAt: october,
          },
          {
            partner: { brawlhallaId: bram, name: 'Bram' },
            season: 41,
            region: 'EU',
            rating: 2100,
            peakRating: 1850,
            tier: 'Diamond',
            wins: 12,
            games: 20,
            seenAt: october,
          },
        ],
        soloTwoVsTwo: {
          season: 41,
          region: 'EU',
          rating: 1900,
          peakRating: 1850,
          tier: 'Platinum 2',
          wins: 12,
          games: 20,
          seenAt: october,
        },
      },
    })
  })

  test('has no rank and no tier of the boards on a standing from last season', async () => {
    const { ranked } = await playerOf(lastSeasonPlayer)

    expect(ranked.oneVsOne).toMatchObject({ season: 40, tier: 'Diamond', rank: null })
  })

  test('has no rank for a player outside the boards', async () => {
    expect((await playerOf(bram)).ranked.oneVsOne).toMatchObject({ season: 41, rank: null })
  })

  test('answers many players in the order asked, once each, without the ids we never saw', async () => {
    const players = await playersOf(`/players?ids=${bram},${unknown},${anna},${bram}, ${nameless}`)

    expect(players.map(({ brawlhallaId }) => brawlhallaId)).toEqual([bram, anna, nameless])
    expect(await playersOf(`/players?ids=${unknown}`)).toEqual([])
  })

  test('takes the commas encoded and counts a repeated id once towards the hundred', async () => {
    const ids = Array.from({ length: 150 }, (_, index) => (index % 2 === 0 ? anna : bram)).join('%2C')

    expect(await playersOf(`/players?ids=${ids}`)).toHaveLength(2)
  })

  test('finds a player by name, old name and id, best match first', async () => {
    const found = async (query: string) => {
      const players = await playersOf(`/players/search?query=${encodeURIComponent(query)}`)

      return players.map(({ brawlhallaId, matchedName }) => ({ brawlhallaId, matchedName }))
    }

    expect(await found('anna')).toEqual([
      { brawlhallaId: anna, matchedName: null },
      { brawlhallaId: bram, matchedName: 'Annabel' },
    ])

    expect(await found(String(cleo))).toEqual([{ brawlhallaId: cleo, matchedName: null }])
    expect(await found(String(nameless))).toEqual([{ brawlhallaId: nameless, matchedName: null }])
    expect(await found(String(unknown))).toEqual([])
    expect(await found('nobody at all')).toEqual([])
    expect(await found('an\0na')).toEqual(await found('anna'))
  })

  test('finds at most 20 players, the one with the typed id first', async () => {
    const crowd = Array.from({ length: 25 }, (_, index) => ({ brawlhallaId: 201 + index, matchedAlias: null }))
    const crowded = createApp(database, async () => crowd)

    for (const { brawlhallaId } of crowd) {
      await insertLeaderboardName(database.sql, brawlhallaId, `Crowd ${brawlhallaId}`)
    }

    const response = await crowded.fetch(
      new Request(`http://api.test/v1/players/search?query=${nameless}`, { headers: { 'x-internal-secret': secret } }),
    )

    const { players } = playerSearchAnswerSchema.parse(await response.json())
    const firstOfTheCrowd = crowd.slice(0, 19).map(({ brawlhallaId }) => brawlhallaId)

    expect(players.map(({ brawlhallaId }) => brawlhallaId)).toEqual([nameless, ...firstOfTheCrowd])
  })

  test('shows a matched name repaired, as it is under otherNames', async () => {
    const [player] = await playersOf(`/players/search?query=${encodeURIComponent('ZoÃ«')}`)

    expect(player).toMatchObject({ brawlhallaId: cleo, matchedName: 'Zoë', otherNames: ['Zoë'] })
  })

  test('has every ladder of the running season with the 1v1 sessions', async () => {
    const { season, ladders } = await historyOf('')

    expect(season).toBe(41)

    expect(ladders.map(({ mode, partner }) => ({ mode, partner }))).toEqual([
      { mode: '1v1', partner: null },
      { mode: '2v2', partner: { brawlhallaId: nameless, name: null } },
      { mode: '2v2', partner: { brawlhallaId: bram, name: 'Bram' } },
      { mode: 'solo2v2', partner: null },
    ])

    const [oneVsOne, ...others] = ladders

    expect(oneVsOne.points.map(({ at }) => at)).toEqual([beforeSessions, ...evening])

    expect(oneVsOne.points[0]).toEqual({
      at: beforeSessions,
      region: 'EU',
      rating: 2500,
      peakRating: 2510,
      tier: 'Diamond',
      wins: 30,
      games: 40,
    })

    expect(oneVsOne.sessions).toEqual([
      { startedAt: evening[0], endedAt: evening[1], games: 6, wins: 4, ratingChange: 30 },
    ])

    expect(others.map(({ sessions }) => sessions)).toEqual([null, null, null])
  })

  test('starts at since, with the point before it', async () => {
    const withoutOffset = await historyOf('?since=2026-12-23T21:00:00Z&mode=1v1')
    const [ladder] = withoutOffset.ladders

    expect(ladder.before?.at).toBe(evening[0])
    expect(ladder.points.map(({ at }) => at)).toEqual([evening[1]])

    expect(await historyOf(`?mode=1v1&since=${encodeURIComponent('2026-12-23T22:00:00+01:00')}`)).toEqual(withoutOffset)
  })

  test('keeps to the mode asked for', async () => {
    const modesOf = async (mode: string) => (await historyOf(`?mode=${mode}`)).ladders.map((ladder) => ladder.mode)

    expect(await modesOf('1v1')).toEqual(['1v1'])
    expect(await modesOf('2v2')).toEqual(['2v2', '2v2'])
    expect(await modesOf('solo2v2')).toEqual(['solo2v2'])
  })

  test('has an older season, and nothing for one we know no start of', async () => {
    const { season, ladders } = await historyOf('?season=40')

    expect(season).toBe(40)
    expect(ladders).toHaveLength(1)
    expect(ladders[0].points.map(({ at }) => at)).toEqual([lastSeason])
    expect(await historyOf('?season=90')).toEqual({ season: 90, ladders: [] })
  })

  test('only reads: nobody is refreshed or counted as viewed', async () => {
    const statements = await captureStatements(database.connectionString, async (client) => {
      const reader = createApp(client)

      for (const { path } of endpoints) {
        const headers = { 'x-internal-secret': secret }
        const response = await reader.fetch(new Request(`http://api.test/v1${path}`, { headers }))

        expect(response.status).toBe(200)
      }
    })

    expect(statements.length).toBeGreaterThan(0)
    expect(statements.filter((statement) => /\b(insert|update|delete)\b/i.test(String(statement)))).toEqual([])
  })
})

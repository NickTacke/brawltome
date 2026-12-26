import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'bun:test'
import { randomUUID } from 'node:crypto'
import type { MatchListQueue, MatchPageInput, RecentMatchesInput } from '@brawltome/contracts'
import { matchSummarySchema, playerMatchesSchema } from '@brawltome/contracts'
import type { TestDatabase } from '@brawltome/foundation/testing'
import { captureStatements, createTestDatabase, genericPlanNodes } from '@brawltome/foundation/testing'
import { noteListQueues } from '../list-queue'
import type { MatchPage } from '../match-lists'
import { listPlayerMatches, listRecentMatches, readMatchRecord } from '../match-lists'
import { fakeReplay } from './fixtures/replays'
import { replaysTestModules } from './testing'

const connectionString = process.env.DATABASE_URL
const you = 7
const uploader = randomUUID()
const start = Date.parse('2026-12-01T00:00:00.000Z')
const day = (days: number) => new Date(start + days * 24 * 60 * 60 * 1000)

type StoredMatch = {
  // the team of each player, or 0 for all of them when there are none; you are the first
  teams?: number[]
  hasTeams?: boolean
  parsedAt?: Date
  playedAt?: Date | null
  listedAt?: Date
  gameQueue?: string | null
  // the players without an id, by slot
  botSlots?: number[]
}

const duel = [0, 0]
const trios = { teams: [1, 1, 1, 2, 2, 2], hasTeams: true }
const doubles = { teams: [1, 1, 2, 2], hasTeams: true }

describe.skipIf(!connectionString)('pages of matches', () => {
  let database: TestDatabase

  beforeAll(async () => {
    database = await createTestDatabase({ label: 'replays_pages', modules: replaysTestModules })
    await database.sql`INSERT INTO accounts.users (id) VALUES (${uploader})`
  }, 20_000)

  afterAll(async () => {
    await database?.drop()
  }, 20_000)

  beforeEach(async () => {
    await database.sql`TRUNCATE replays.match_players, replays.matches, replays.replay_files CASCADE`
  })

  async function stored({
    teams = duel,
    hasTeams = false,
    parsedAt = day(1),
    playedAt = null,
    listedAt = playedAt ?? parsedAt,
    gameQueue = null,
    botSlots = [],
  }: StoredMatch = {}) {
    const isCustom = gameQueue === null || gameQueue === 'custom'
    const { digest } = fakeReplay()
    const id = randomUUID()

    await database.sql`INSERT INTO replays.replay_files (digest, byte_size) VALUES (${digest}, 64)`

    await database.sql`
      INSERT INTO replays.matches (id, digest, candidate_key, patch, format, build, map_id, map_name, mode_name, queue,
        is_ranked, is_custom, has_teams, has_team_damage, stocks, duration_ms, is_reliable, failed_checks, unchecked,
        parsed_at, played_at, listed_at)
      VALUES (${id}, ${digest}, 'key', '11.02', 1, 'dev-1', 1, 'Map', 'Stock', ${gameQueue}, ${gameQueue === 'ranked'}, ${isCustom},
        ${hasTeams}, false, 3, 180000, true, '[]', '[]', ${parsedAt}, ${playedAt},
        ${listedAt})
    `

    for (const [index, team] of teams.entries()) {
      const brawlhallaId = botSlots.includes(index + 1) ? 0 : you + index

      await database.sql`
        INSERT INTO replays.match_players (match_id, slot, brawlhalla_id, name, team, legend_id, legend_name,
          damage_dealt, damage_taken, kos, deaths, suicides, team_kos, clashes, dodges, air_dodges, jumps, air_jumps,
          dashes, dash_jumps, time_in_air_ms, time_on_ground_ms, time_on_wall_ms, weapons)
        VALUES (${id}, ${index + 1}, ${brawlhallaId}, 'Player', ${team}, 3, 'EMBER', 200, 200, 3, ${index}, 0, 0, 0, 0,
          0, 0, 0, 0, 0, 0, 0, 0, '{}')
      `
    }

    await database.sql`
      WITH upload AS (
        INSERT INTO replays.uploads (account_id, digest, byte_size, status) VALUES (${uploader}, ${digest}, 64, 'done')
        RETURNING id
      )
      INSERT INTO replays.match_uploads (match_id, upload_id) SELECT ${id}, id FROM upload
    `

    await noteListQueues(database.sql, [id])

    return id
  }

  const lists = () => ({ sql: database.sql, mapPictures: async () => new Map<string, string>() })
  const yours = (input: Partial<MatchPageInput> = {}) => listPlayerMatches(lists(), you, { limit: 20, ...input })
  const everyones = (input: Partial<RecentMatchesInput> = {}) => listRecentMatches(lists(), { limit: 20, ...input })
  const idsOf = (page: MatchPage) => page.matches.map((match) => match.id)

  // every page of a list, one after the other
  async function pagesOf(list: typeof yours, input: Partial<MatchPageInput>): Promise<string[][]> {
    const pages = []
    let cursor: string | undefined

    do {
      const page: MatchPage = await list({ ...input, cursor })

      pages.push(idsOf(page))
      cursor = page.nextCursor ?? undefined
    } while (cursor && pages.length < 20)

    return pages
  }

  test('a player’s list has their matches against bots, who have no id, and everyone’s doesn’t', async () => {
    const withBot = await stored({ botSlots: [2] })
    const withPlayer = await stored({ parsedAt: day(0) })

    const page = playerMatchesSchema.parse(await yours())

    expect(page.matches.map((match) => match.id)).toEqual([withBot, withPlayer])
    expect(page.matches[0]?.players.map((player) => player.brawlhallaId)).toEqual([you, null])
    expect(idsOf(await everyones())).toEqual([withPlayer])
  })

  test('a queue holds the matches with that many players, custom rooms too, whatever the game called it', async () => {
    const custom = await stored({ gameQueue: null })
    const ranked = await stored({ gameQueue: 'ranked' })
    const teams = await stored({ ...doubles, gameQueue: null })
    const four = await stored({ teams: [0, 0, 0, 0], gameQueue: 'ranked' })
    const threeTeams = await stored({ teams: [1, 1, 2, 2, 3, 3], hasTeams: true })
    const threes = await stored({ teams: [1, 1, 1, 2, 2, 2], hasTeams: true })
    const threeOnOne = await stored({ teams: [1, 1, 1, 2], hasTeams: true })

    const inQueue = async (list: typeof yours, queue?: MatchListQueue) => idsOf(await list({ queue })).sort()

    for (const list of [yours, everyones]) {
      expect(await inQueue(list, '1v1')).toEqual([custom, ranked].sort())
      expect(await inQueue(list, '2v2')).toEqual([teams])
      expect(await inQueue(list, 'ffa')).toEqual([four, threeTeams].sort())
      expect(await inQueue(list)).toEqual([custom, ranked, teams, four, threeTeams, threes, threeOnOne].sort())
    }
  })

  test('everyone’s list has unranked matches only when asked for, a player’s own always', async () => {
    const ranked = await stored({ gameQueue: 'ranked' })
    const unranked = await stored({ gameQueue: 'unranked' })
    const other = await stored({ ...trios, gameQueue: 'other' })
    const custom = await stored({ gameQueue: 'custom' })
    const sorted = (page: MatchPage) => idsOf(page).sort()

    expect(sorted(await everyones())).toEqual([ranked, custom].sort())
    expect(sorted(await everyones({ unranked: 'shown' }))).toEqual([ranked, unranked, other, custom].sort())
    expect(sorted(await yours())).toEqual([ranked, unranked, other, custom].sort())
  })

  test('everyone’s free for alls come without asking for unranked, as none is ranked', async () => {
    const casual = await stored({ teams: [0, 0, 0, 0], gameQueue: 'other' })

    expect(idsOf(await everyones({ queue: 'ffa' }))).toEqual([casual])
    expect(idsOf(await everyones())).toEqual([])
  })

  test('a record counts unranked matches apart', async () => {
    await stored({ gameQueue: 'ranked' })
    await stored({ gameQueue: 'unranked' })
    await stored({ gameQueue: 'other' })

    expect(await readMatchRecord(database.sql, you)).toMatchObject({ games: 3, wins: 1, unranked: 2 })
  })

  test('the pages of a queue go on where the last one ended', async () => {
    const duels = []

    // a doubles match between every two duels
    for (let index = 0; index < 5; index++) {
      duels.unshift(await stored({ parsedAt: day(index) }))
      await stored({ ...doubles, parsedAt: day(index + 0.5) })
    }

    const expected = [duels.slice(0, 2), duels.slice(2, 4), duels.slice(4)]

    expect(await pagesOf(yours, { queue: '1v1', limit: 2 })).toEqual(expected)
    expect(await pagesOf(everyones, { queue: '1v1', limit: 2 })).toEqual(expected)
  })

  test('a hidden match is on no page and in no record, and leaves no gap in either', async () => {
    const shown = []

    for (let index = 0; index < 4; index++) {
      shown.unshift(await stored({ parsedAt: day(index) }))
      await hide(await stored({ parsedAt: day(index + 0.5) }))
    }

    const expected = [shown.slice(0, 2), shown.slice(2)]

    expect(await pagesOf(yours, { limit: 2 })).toEqual(expected)
    expect(await pagesOf(everyones, { limit: 2 })).toEqual(expected)
    expect((await readMatchRecord(database.sql, you)).games).toBe(4)
  })

  test('a custom room nobody uploaded is on no page and in no record, though its site made it public', async () => {
    const shown = await stored({ gameQueue: 'custom', parsedAt: day(0) })
    const unclaimed = await stored({ gameQueue: 'custom', parsedAt: day(1) })

    await dropUploads(unclaimed)

    expect(await pagesOf(yours, { limit: 1 })).toEqual([[shown]])
    expect(await pagesOf(everyones, { limit: 1 })).toEqual([[shown]])
    expect((await readMatchRecord(database.sql, you)).games).toBe(1)
  })

  async function dropUploads(id: string): Promise<void> {
    await database.sql`DELETE FROM replays.match_uploads WHERE match_id = ${id}`
  }

  async function hide(id: string): Promise<void> {
    await dropUploads(id)

    await database.sql`
      UPDATE replays.replay_files SET is_private = true
      WHERE digest = (SELECT digest FROM replays.matches WHERE id = ${id})
    `
  }

  test('a page holds as many matches as asked for, and says whether there are more', async () => {
    for (let index = 0; index < 3; index++) {
      await stored({ parsedAt: day(index) })
    }

    expect((await everyones({ limit: 3 })).nextCursor).toBeNull()
    expect((await everyones({ limit: 2 })).nextCursor).toBeString()
    expect((await everyones({ limit: 2 })).matches).toHaveLength(2)
  })

  test('your matches and everyone’s go by the time each is listed at, not by when it was read', async () => {
    const oldGameSentLast = await stored({ parsedAt: day(10), playedAt: day(1) })
    const unknown = await stored({ parsedAt: day(11), listedAt: day(5) })
    const playedLast = await stored({ parsedAt: day(4), playedAt: day(8) })

    expect(await pagesOf(yours, { limit: 1 })).toEqual([[playedLast], [unknown], [oldGameSentLast]])
    expect(await pagesOf(everyones, { limit: 1 })).toEqual([[playedLast], [unknown], [oldGameSentLast]])
  })

  test('matches with the same time are each listed once, whatever the page size', async () => {
    const same = [
      await stored({ parsedAt: day(3) }),
      await stored({ parsedAt: day(9), playedAt: day(3) }),
      await stored({ parsedAt: day(2), playedAt: day(3) }),
      await stored({ parsedAt: day(3) }),
      await stored({ parsedAt: day(3) }),
    ]

    const newestIdFirst = [...same].sort().reverse()

    for (const limit of [1, 2, 3, 5]) {
      expect((await pagesOf(yours, { limit })).flat()).toEqual(newestIdFirst)
      expect((await pagesOf(everyones, { limit })).flat()).toEqual(newestIdFirst)
    }
  })

  test('a match carries when it was played and each player’s best string, null for what is unknown', async () => {
    const known = await stored({ parsedAt: day(3), playedAt: day(2) })

    const bestString = {
      damage: 55,
      moves: [
        { move: 'Side light', weapon: 'Axe' },
        { move: 'Recovery', weapon: 'Axe' },
      ],
    }

    await stored({ parsedAt: day(1) })

    await database.sql`
      UPDATE replays.match_players SET best_string = ${JSON.stringify(bestString)}::text::jsonb
      WHERE match_id = ${known} AND slot = 1
    `

    await database.sql`UPDATE replays.match_players SET best_string = 'null' WHERE match_id = ${known} AND slot = 2`

    const { matches } = await everyones()

    expect(matches.map((match) => match.playedAt)).toEqual([day(2).toISOString(), null])
    expect(matches[0]?.players.map((player) => player.bestString)).toEqual([bestString, null])
    expect(matches[1]?.players.map((player) => player.bestString)).toEqual([null, null])
    expect(matches.every((match) => matchSummarySchema.safeParse(match).success)).toBe(true)
  })

  test("a page of everyone's list reads an index in its order, however many matches there are", async () => {
    await database.sql`
      INSERT INTO replays.replay_files (digest, byte_size)
      SELECT 'sha256:' || lpad(to_hex(n), 64, '0'), 64 FROM generate_series(1, 10000) AS n
    `

    await database.sql`
      INSERT INTO replays.matches (id, digest, candidate_key, patch, format, build, map_id, map_name, mode_name,
        is_ranked, is_custom, has_teams, has_team_damage, duration_ms, is_reliable, failed_checks, unchecked, parsed_at,
        listed_at, list_queue)
      SELECT gen_random_uuid(), 'sha256:' || lpad(to_hex(n), 64, '0'), 'key', '11.02', 1, 'dev-1', 1, 'Map', 'Stock',
        true, false, false, false, 180000, true, '[]', '[]', ${day(0)}, ${day(0)}::timestamptz - n * interval '1 hour',
        CASE WHEN n % 100 = 0 THEN 'ffa' ELSE '1v1' END
      FROM generate_series(1, 10000) AS n
    `

    await database.sql`ANALYZE replays.matches`

    const { nextCursor } = await everyones()

    const indexesOf = async (queue?: MatchListQueue) => {
      const [statement] = await captureStatements(database.connectionString, ({ sql }) =>
        listRecentMatches({ ...lists(), sql }, { limit: 20, queue, cursor: nextCursor ?? undefined }),
      )

      const nodes = await genericPlanNodes(database.sql, statement)

      expect(nodes.filter((node) => /Seq Scan|Sort/.test(node['Node Type']))).toEqual([])

      return nodes.map((node) => node['Index Name'])
    }

    expect(await indexesOf()).toContain('replays_matches_listed_idx')
    expect(await indexesOf('ffa')).toContain('replays_matches_queue_listed_idx')
  })

  test('your record covers every queue', async () => {
    await stored()
    await stored(doubles)

    expect((await readMatchRecord(database.sql, you)).games).toBe(2)
  })
})

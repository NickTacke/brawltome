import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'bun:test'
import { randomUUID } from 'node:crypto'
import { accountsTestModules } from '@brawltome/accounts/testing'
import type { MatchListQueue, MatchPageInput } from '@brawltome/contracts'
import { matchSummarySchema } from '@brawltome/contracts'
import type { TestDatabase } from '@brawltome/foundation/testing'
import { createTestDatabase } from '@brawltome/foundation/testing'
import { replaysModule } from '../index'
import { noteListQueues } from '../list-queue'
import type { MatchPage } from '../match-lists'
import { listPlayerMatches, listRecentMatches, readMatchRecord } from '../match-lists'
import { fakeReplay } from './fixtures/replays'

const connectionString = process.env.DATABASE_URL
const you = 7
const start = Date.parse('2026-12-01T00:00:00.000Z')
const day = (days: number) => new Date(start + days * 24 * 60 * 60 * 1000)

type StoredMatch = {
  // the team of each player, or 0 for all of them when there are none; you are the first
  teams?: number[]
  hasTeams?: boolean
  parsedAt?: Date
  playedAt?: Date | null
  gameQueue?: string | null
}

const duel = [0, 0]
const doubles = { teams: [1, 1, 2, 2], hasTeams: true }

describe.skipIf(!connectionString)('pages of matches', () => {
  let database: TestDatabase

  beforeAll(async () => {
    database = await createTestDatabase({ label: 'replays_pages', modules: [...accountsTestModules, replaysModule] })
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
    gameQueue = null,
  }: StoredMatch = {}) {
    const { digest } = fakeReplay()
    const id = randomUUID()

    await database.sql`INSERT INTO replays.replay_files (digest, byte_size) VALUES (${digest}, 64)`

    await database.sql`
      INSERT INTO replays.matches (id, digest, candidate_key, patch, format, build, map_id, map_name, mode_name, queue,
        is_ranked, is_custom, has_teams, has_team_damage, stocks, duration_ms, is_reliable, failed_checks, unchecked,
        parsed_at, played_at)
      VALUES (${id}, ${digest}, 'key', '11.02', 1, 'dev-1', 1, 'Map', 'Stock', ${gameQueue}, false, ${gameQueue === null},
        ${hasTeams}, false, 3, 180000, true, '[]', '[]', ${parsedAt}, ${playedAt})
    `

    for (const [index, team] of teams.entries()) {
      await database.sql`
        INSERT INTO replays.match_players (match_id, slot, brawlhalla_id, name, team, legend_id, legend_name,
          damage_dealt, damage_taken, kos, deaths, suicides, team_kos, clashes, dodges, air_dodges, jumps, air_jumps,
          dashes, dash_jumps, time_in_air_ms, time_on_ground_ms, time_on_wall_ms, weapons)
        VALUES (${id}, ${index + 1}, ${you + index}, 'Player', ${team}, 3, 'EMBER', 200, 200, 3, ${index}, 0, 0, 0, 0,
          0, 0, 0, 0, 0, 0, 0, 0, '{}')
      `
    }

    await noteListQueues(database.sql, [id])

    return id
  }

  const lists = () => ({ sql: database.sql, mapPictures: async () => new Map<string, string>() })
  const yours = (input: Partial<MatchPageInput> = {}) => listPlayerMatches(lists(), you, { limit: 20, ...input })
  const everyones = (input: Partial<MatchPageInput> = {}) => listRecentMatches(lists(), { limit: 20, ...input })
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

  test('a page holds as many matches as asked for, and says whether there are more', async () => {
    for (let index = 0; index < 3; index++) {
      await stored({ parsedAt: day(index) })
    }

    expect((await everyones({ limit: 3 })).nextCursor).toBeNull()
    expect((await everyones({ limit: 2 })).nextCursor).toBeString()
    expect((await everyones({ limit: 2 })).matches).toHaveLength(2)
  })

  test('your matches go by when they were played, or first read when nobody knows; everyone’s by when they were read', async () => {
    const oldGameSentLast = await stored({ parsedAt: day(10), playedAt: day(1) })
    const unknown = await stored({ parsedAt: day(5) })
    const playedLast = await stored({ parsedAt: day(4), playedAt: day(8) })

    expect(await pagesOf(yours, { limit: 1 })).toEqual([[playedLast], [unknown], [oldGameSentLast]])
    expect(await pagesOf(everyones, { limit: 1 })).toEqual([[oldGameSentLast], [unknown], [playedLast]])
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
    }

    expect((await pagesOf(everyones, { limit: 2 })).flat().sort()).toEqual([...same].sort())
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

  test('your record covers every queue', async () => {
    await stored()
    await stored(doubles)

    expect((await readMatchRecord(database.sql, you)).games).toBe(2)
  })
})

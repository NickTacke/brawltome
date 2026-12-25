import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'bun:test'
import { randomUUID } from 'node:crypto'
import type { TestDatabase } from '@brawltome/foundation/testing'
import { createTestDatabase, silentLogger } from '@brawltome/foundation/testing'
import { listPlayerMatches } from '../match-lists'
import { getMatch } from '../reads'
import { fakeReplay } from './fixtures/replays'
import { createMemoryObjectStore, replaysTestModules } from './testing'

const connectionString = process.env.DATABASE_URL
const evening = Date.parse('2026-12-22T19:00:00.000Z')
const at = (seconds: number) => new Date(evening + seconds * 1000)
const [you, first, second, third] = [7, 21, 22, 23]

type SentMatch = {
  // in seconds after 19:00
  arrived: number
  opponent?: number
  playedAt?: Date
  listedAt?: Date
  recordingOf?: string
}

describe.skipIf(!connectionString)('when a match another site sent arrived', () => {
  let database: TestDatabase

  beforeAll(async () => {
    database = await createTestDatabase({ label: 'replays_arrivals', modules: replaysTestModules })
  }, 20_000)

  afterAll(async () => {
    await database?.drop()
  }, 20_000)

  beforeEach(async () => {
    await database.sql`TRUNCATE replays.match_players, replays.matches, replays.uploads, replays.replay_files CASCADE`
  })

  // each takes three minutes, and is read ten seconds after it came in
  async function sent({ arrived, opponent = first, playedAt, listedAt, recordingOf }: SentMatch): Promise<string> {
    const { digest } = fakeReplay()
    const id = randomUUID()
    const readAt = at(arrived + 10)

    await database.sql`
      INSERT INTO replays.replay_files (digest, byte_size, created_at) VALUES (${digest}, 64, ${at(arrived)})
    `

    await database.sql`
      INSERT INTO replays.matches (id, digest, candidate_key, patch, format, build, map_id, map_name, mode_name, queue,
        is_ranked, is_custom, has_teams, has_team_damage, duration_ms, is_reliable, failed_checks, unchecked, parsed_at,
        played_at, listed_at)
      VALUES (${id}, ${digest}, ${recordingOf ?? id}, '11.02', 1, 'dev-1', 1, 'Map', 'Stock', 'ranked', true, false,
        false, false, 180000, true, '[]', '[]', ${readAt}, ${playedAt ?? null}, ${listedAt ?? playedAt ?? readAt})
    `

    for (const [index, player] of [you, opponent].entries()) {
      await database.sql`
        INSERT INTO replays.match_players (match_id, slot, brawlhalla_id, name, team, legend_id, legend_name,
          damage_dealt, damage_taken, kos, deaths, suicides, team_kos, clashes, dodges, air_dodges, jumps, air_jumps,
          dashes, dash_jumps, time_in_air_ms, time_on_ground_ms, time_on_wall_ms, weapons)
        VALUES (${id}, ${index + 1}, ${player}, 'Player', 0, 3, 'EMBER', 200, 200, 3, ${index}, 0, 0, 0, 0, 0, 0, 0, 0,
          0, 0, 0, 0, '{}')
      `
    }

    return id
  }

  async function upload(matchId: string, rejection: { code: string } | null = null): Promise<void> {
    const accountId = randomUUID()

    await database.sql`INSERT INTO accounts.users (id) VALUES (${accountId})`

    await database.sql`
      INSERT INTO replays.uploads (account_id, digest, byte_size, status, rejection)
      SELECT ${accountId}, digest, 64, ${rejection ? 'rejected' : 'done'},
        ${rejection && JSON.stringify(rejection)}::text::jsonb
      FROM replays.matches WHERE id = ${matchId}
    `
  }

  // from every page of their list
  async function arrivalsOf(player: number, limit = 20, cursor?: string): Promise<Array<string | null | undefined>> {
    const deps = { sql: database.sql, mapPictures: async () => new Map<string, string>() }
    const { matches, nextCursor } = await listPlayerMatches(deps, player, { limit, cursor })
    const arrivals = matches.map((match) => match.arrivedAt)

    return nextCursor ? [...arrivals, ...(await arrivalsOf(player, limit, nextCursor))] : arrivals
  }

  test('is told for matches that came in one after the other as they were played', async () => {
    await sent({ arrived: 0 })
    await sent({ arrived: 180 })
    await sent({ arrived: 400 })

    expect(await arrivalsOf(you)).toEqual([at(400), at(180), at(0)].map((time) => time.toISOString()))
  })

  test('is told to nobody in them for matches sent in one go, on every page', async () => {
    await sent({ arrived: 0, opponent: first })
    await sent({ arrived: 10, opponent: second })
    await sent({ arrived: 20, opponent: third })

    expect(await arrivalsOf(you)).toEqual([null, null, null])
    expect(await arrivalsOf(you, 1)).toEqual([null, null, null])

    for (const opponent of [first, second, third]) {
      expect(await arrivalsOf(opponent)).toEqual([null])
    }
  })

  test('is told for a match that came in along with one of other players', async () => {
    const other = await sent({ arrived: 5 })

    await database.sql`UPDATE replays.match_players SET brawlhalla_id = brawlhalla_id + 100 WHERE match_id = ${other}`
    await sent({ arrived: 0 })

    expect(await arrivalsOf(you)).toEqual([at(0).toISOString()])
  })

  test('is told for both players’ recordings of one match', async () => {
    const recording = await sent({ arrived: 0 })

    await sent({ arrived: 4, recordingOf: recording })

    expect(await arrivalsOf(you)).toEqual([at(4).toISOString(), at(0).toISOString()])
  })

  test('is not told for a match with a time of its own, or one somebody uploaded', async () => {
    await sent({ arrived: 1000, playedAt: at(900) })
    await upload(await sent({ arrived: 500 }))
    await upload(await sent({ arrived: 0 }), { code: 'not-your-match' })

    expect(await arrivalsOf(you)).toEqual([null, null, null])
  })

  test('is not told for a match from an ended patch, nor for one sent along with it', async () => {
    await sent({ arrived: 0, listedAt: at(-100_000) })
    await sent({ arrived: 10 })

    expect(await arrivalsOf(you)).toEqual([null, null])
  })

  // as the match's own page is told them
  async function timesOf(matchId: string) {
    const match = await getMatch(
      {
        database,
        objectStore: createMemoryObjectStore(),
        artStore: null,
        artHosts: null,
        mapPictures: async () => new Map(),
        logger: silentLogger,
      },
      matchId,
    )

    return { playedAt: match?.playedAt, arrivedAt: match?.arrivedAt }
  }

  test('is told on the match’s own page as in the lists', async () => {
    const played = await sent({ arrived: 9000, playedAt: at(8900) })
    const arrived = await sent({ arrived: 0 })
    const uploaded = await sent({ arrived: 4000 })

    await upload(uploaded)

    expect(await timesOf(played)).toEqual({ playedAt: at(8900).toISOString(), arrivedAt: null })
    expect(await timesOf(arrived)).toEqual({ playedAt: null, arrivedAt: at(0).toISOString() })
    expect(await timesOf(uploaded)).toEqual({ playedAt: null, arrivedAt: null })
  })
})

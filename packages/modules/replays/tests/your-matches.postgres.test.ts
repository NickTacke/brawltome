import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'bun:test'
import { randomUUID } from 'node:crypto'
import type { MatchListInput } from '@brawltome/contracts'
import { myMatchesSchema } from '@brawltome/contracts'
import type { TestDatabase } from '@brawltome/foundation/testing'
import { captureStatements, createTestDatabase, genericPlanNodes } from '@brawltome/foundation/testing'
import { listYourMatches } from '../your-matches'
import { fakeReplay } from './fixtures/replays'
import { replaysTestModules } from './testing'

const connectionString = process.env.DATABASE_URL
const main = { brawlhallaId: 7, name: 'Main' }
const alt = 70
const start = Date.parse('2026-12-01T00:00:00.000Z')

type Upload = { by: string; byOperator?: boolean }

type StoredMatch = {
  ids?: number[]
  uploads?: Upload[]
  mapName?: string
  queue?: string
  daysAgo?: number
  isPrivate?: boolean
}

describe.skipIf(!connectionString)('your matches', () => {
  let database: TestDatabase
  let you: string
  let someone: string

  beforeAll(async () => {
    database = await createTestDatabase({ label: 'replays_yours', modules: replaysTestModules })
  }, 20_000)

  afterAll(async () => {
    await database?.drop()
  }, 20_000)

  beforeEach(async () => {
    await database.sql`TRUNCATE replays.matches, replays.replay_files CASCADE`
    you = await account()
    someone = await account()
  })

  async function account(): Promise<string> {
    const id = randomUUID()

    await database.sql`INSERT INTO accounts.users (id) VALUES (${id})`

    return id
  }

  // the first player wins
  async function stored(match: StoredMatch = {}): Promise<string> {
    const { ids = [main.brawlhallaId, 8], uploads = [], mapName = 'Map', queue = '1v1', daysAgo = 0 } = match
    const { digest } = fakeReplay()
    const id = randomUUID()
    const listedAt = new Date(start - daysAgo * 24 * 60 * 60 * 1000)

    await database.sql`
      INSERT INTO replays.replay_files (digest, byte_size, is_private) VALUES (${digest}, 64, ${match.isPrivate ?? false})
    `

    await database.sql`
      INSERT INTO replays.matches (id, digest, candidate_key, patch, format, build, map_id, map_name, mode_name,
        is_ranked, is_custom, has_teams, has_team_damage, stocks, duration_ms, is_reliable, failed_checks, unchecked,
        listed_at, list_queue)
      VALUES (${id}, ${digest}, 'key', '11.02', 1, 'dev-1', 1, ${mapName}, 'Stock', true, false, false, false, 3, 180000,
        true, '[]', '[]', ${listedAt}, ${queue})
    `

    for (const [index, brawlhallaId] of ids.entries()) {
      await database.sql`
        INSERT INTO replays.match_players (match_id, slot, brawlhalla_id, name, team, legend_id, legend_name,
          damage_dealt, damage_taken, kos, deaths, suicides, team_kos, clashes, dodges, air_dodges, jumps, air_jumps,
          dashes, dash_jumps, time_in_air_ms, time_on_ground_ms, time_on_wall_ms, weapons)
        VALUES (${id}, ${index + 1}, ${brawlhallaId}, ${`Player ${index + 1}`}, 0, 17, 'RED RAPTOR', 200, 200, 3,
          ${index === 0 ? 1 : 3}, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, '{}')
      `
    }

    for (const { by, byOperator = false } of uploads) {
      await database.sql`
        WITH upload AS (
          INSERT INTO replays.uploads (account_id, digest, byte_size, status, by_operator)
          VALUES (${by}, ${digest}, 64, 'done', ${byOperator}) RETURNING id
        )
        INSERT INTO replays.match_uploads (match_id, upload_id) SELECT ${id}, id FROM upload
      `
    }

    return id
  }

  const lists = () => ({ sql: database.sql, mapPictures: async () => new Map<string, string>() })

  function yours(input: Partial<MatchListInput> = {}, player: typeof main | null = main) {
    return listYourMatches(lists(), { accountId: you, player }, { limit: 20, ...input })
  }

  const idsOf = (page: { matches: Array<{ id: string }> }) => page.matches.map((match) => match.id)

  test('are your player’s and the ones you uploaded, each once, newest first', async () => {
    const played = await stored({ daysAgo: 3, uploads: [{ by: someone }] })
    const onAnAlt = await stored({ daysAgo: 2, ids: [alt, 9], uploads: [{ by: you }] })
    const both = await stored({ daysAgo: 1, uploads: [{ by: you }, { by: someone }] })

    await stored({ ids: [8, 9], uploads: [{ by: someone }] })

    const page = await yours()

    expect(idsOf(page)).toEqual([both, onAnAlt, played])
    expect(myMatchesSchema.parse(page)).toEqual(page)
  })

  test('only count your linked player’s in the record, and say how many others there are', async () => {
    await stored()
    await stored({ uploads: [{ by: you }] })
    await stored({ ids: [alt, 9], uploads: [{ by: you }] })

    const page = await yours()

    expect(page.record).toMatchObject({ games: 2, wins: 2 })
    expect(page.others).toBe(1)
  })

  test('say nothing of others when every upload has your linked player in it', async () => {
    await stored({ uploads: [{ by: you }] })

    expect(await yours()).not.toHaveProperty('others')
  })

  test('are your uploads alone without a linked player', async () => {
    const uploaded = await stored({ ids: [alt, 9], uploads: [{ by: you }] })

    await stored()

    const page = await yours({}, null)

    expect(idsOf(page)).toEqual([uploaded])
    expect(page).toMatchObject({ player: null, record: { games: 0 }, others: 1 })
  })

  test('leave out what an operator uploaded for others, and matches that only name their players', async () => {
    await stored({ ids: [alt, 9], uploads: [{ by: you, byOperator: true }] })
    await stored({ ids: [0, 0], uploads: [{ by: you }] })

    const page = await yours()

    expect(page.matches).toEqual([])
    expect(page).not.toHaveProperty('others')
  })

  test('have a private match only once somebody uploaded it', async () => {
    const uploaded = await stored({ isPrivate: true, ids: [alt, 9], uploads: [{ by: you }] })

    await stored({ isPrivate: true })

    expect(idsOf(await yours())).toEqual([uploaded])
  })

  test('are counted apart for a search and a queue', async () => {
    const played = await stored({ mapName: 'Fortress', daysAgo: 1 })
    const other = await stored({ mapName: 'Fortress', daysAgo: 2, ids: [alt, 9], uploads: [{ by: you }] })

    await stored({ mapName: 'Fortress', queue: '2v2', ids: [alt, 9], uploads: [{ by: you }] })
    await stored({ ids: [alt, 9], uploads: [{ by: you }] })

    const page = await yours({ q: ['fortress'], queue: '1v1' })

    expect(idsOf(page)).toEqual([played, other])
    expect(page.others).toBe(3)
    expect(page.found).toEqual({ games: 1, wins: 1, draws: 0, unranked: 0, others: 1 })
  })

  test('go on over pages, and only the first counts them', async () => {
    const newest = await stored({ daysAgo: 1 })
    const middle = await stored({ daysAgo: 2, ids: [alt, 9], uploads: [{ by: you }] })
    const oldest = await stored({ daysAgo: 3 })

    const first = await yours({ limit: 2 })
    const next = await yours({ limit: 2, cursor: first.nextCursor ?? undefined })

    expect(idsOf(first)).toEqual([newest, middle])
    expect(idsOf(next)).toEqual([oldest])
    expect(next.record).toBeNull()
    expect(next).not.toHaveProperty('others')
  })

  test('are found by your player and your uploads, however many matches there are', async () => {
    await database.sql`
      INSERT INTO accounts.users (id) SELECT md5('user' || n)::uuid FROM generate_series(1, 1000) AS n
      ON CONFLICT DO NOTHING
    `

    await database.sql`
      INSERT INTO replays.replay_files (digest, byte_size)
      SELECT 'sha256:' || lpad(to_hex(n), 64, '0'), 64 FROM generate_series(1, 10000) AS n
    `

    await database.sql`
      INSERT INTO replays.matches (id, digest, candidate_key, patch, format, build, map_id, map_name, mode_name,
        is_ranked, is_custom, has_teams, has_team_damage, duration_ms, is_reliable, failed_checks, unchecked, listed_at)
      SELECT md5(n::text)::uuid, 'sha256:' || lpad(to_hex(n), 64, '0'), 'key', '11.02', 1, 'dev-1', 1, 'Map', 'Stock',
        true, false, false, false, 180000, true, '[]', '[]',
        ${new Date(start)}::timestamptz - n * interval '1 hour'
      FROM generate_series(1, 10000) AS n
    `

    await database.sql`
      INSERT INTO replays.match_players (match_id, slot, brawlhalla_id, name, team, legend_id, legend_name,
        damage_dealt, damage_taken, kos, deaths, suicides, team_kos, clashes, dodges, air_dodges, jumps, air_jumps,
        dashes, dash_jumps, time_in_air_ms, time_on_ground_ms, time_on_wall_ms, weapons)
      SELECT md5(n::text)::uuid, slot, n + slot, 'Player', 0, 17, 'RED RAPTOR', 200, 200, 3, 1, 0, 0, 0, 0, 0, 0, 0, 0,
        0, 0, 0, 0, '{}'
      FROM generate_series(1, 10000) AS n, generate_series(1, 2) AS slot
    `

    await database.sql`
      INSERT INTO replays.uploads (id, account_id, digest, byte_size, status)
      SELECT md5(n::text)::uuid, md5('user' || (1 + n % 1000))::uuid, 'sha256:' || lpad(to_hex(n), 64, '0'), 64, 'done'
      FROM generate_series(1, 10000) AS n
    `

    await database.sql`
      INSERT INTO replays.match_uploads (match_id, upload_id)
      SELECT md5(n::text)::uuid, md5(n::text)::uuid FROM generate_series(1, 10000) AS n
    `

    await database.sql`ANALYZE replays.matches, replays.match_players, replays.uploads, replays.match_uploads`

    const statements = await captureStatements(database.connectionString, async ({ sql }) => {
      await listYourMatches({ ...lists(), sql }, { accountId: you, player: main }, { limit: 20, q: ['map'] })
    })

    const aboutYours = statements.filter((statement) => statement.includes('replays.uploads AS upload'))

    // the list, and the others counted for all and for the search
    expect(aboutYours).toHaveLength(3)

    for (const statement of aboutYours) {
      const nodes = await genericPlanNodes(database.sql, statement)

      expect(nodes.filter((node) => node['Node Type'].includes('Seq Scan'))).toEqual([])
      expect(nodes.map((node) => node['Index Name'])).toContain('replays_uploads_account_created_idx')
    }
  }, 20_000)
})

import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'bun:test'
import { randomUUID } from 'node:crypto'
import { accountsTestModules } from '@brawltome/accounts/testing'
import type { MatchPageInput } from '@brawltome/contracts'
import { olderMatchesSchema } from '@brawltome/contracts'
import type { TestDatabase } from '@brawltome/foundation/testing'
import { captureStatements, createTestDatabase, genericPlanNodes } from '@brawltome/foundation/testing'
import { replaysModule } from '../index'
import { noteListQueues } from '../list-queue'
import { listRecentMatches } from '../match-lists'
import { hasOlderMatches, listOlderMatches } from '../older-matches'
import { fakeReplay } from './fixtures/replays'

const connectionString = process.env.DATABASE_URL
const day = (days: number) => new Date(Date.parse('2026-01-01T00:00:00.000Z') + days * 24 * 60 * 60 * 1000)

type StoredMatch = {
  uploaders?: string[]
  ids?: number[]
  // the team of each player, or none
  teams?: number[]
  deaths?: number[]
  listedAt?: Date
}

describe.skipIf(!connectionString)('older matches', () => {
  let database: TestDatabase
  let you: string
  let someone: string

  beforeAll(async () => {
    database = await createTestDatabase({ label: 'replays_older', modules: [...accountsTestModules, replaysModule] })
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

  async function stored({
    uploaders = [you],
    ids = [0, 0],
    teams,
    deaths = ids.map((_, index) => index),
    listedAt = day(1),
  }: StoredMatch = {}): Promise<string> {
    const { digest } = fakeReplay()
    const id = randomUUID()

    await database.sql`INSERT INTO replays.replay_files (digest, byte_size) VALUES (${digest}, 64)`

    await database.sql`
      INSERT INTO replays.matches (id, digest, candidate_key, patch, format, build, map_id, map_name, mode_name,
        is_ranked, is_custom, has_teams, has_team_damage, stocks, duration_ms, is_reliable, failed_checks, unchecked,
        listed_at)
      VALUES (${id}, ${digest}, 'key', '9.05', 1, 'dev-1', 1, 'Map', 'Stock', true, false, ${teams !== undefined},
        false, 3, 180000, true, '[]', '[]', ${listedAt})
    `

    for (const [index, brawlhallaId] of ids.entries()) {
      await database.sql`
        INSERT INTO replays.match_players (match_id, slot, brawlhalla_id, name, team, legend_id, legend_name,
          damage_dealt, damage_taken, kos, deaths, suicides, team_kos, clashes, dodges, air_dodges, jumps, air_jumps,
          dashes, dash_jumps, time_in_air_ms, time_on_ground_ms, time_on_wall_ms, weapons)
        VALUES (${id}, ${index + 1}, ${brawlhallaId}, ${`Player ${index + 1}`}, ${teams?.[index] ?? 0}, 3, 'EMBER', 200,
          200, 3, ${deaths[index] ?? 0}, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, '{}')
      `
    }

    await noteListQueues(database.sql, [id])

    for (const uploader of uploaders) {
      await uploadedBy(uploader, id, digest)
    }

    return id
  }

  async function uploadedBy(accountId: string, matchId: string, digest: string): Promise<void> {
    await database.sql`
      WITH upload AS (
        INSERT INTO replays.uploads (account_id, digest, byte_size, status) VALUES (${accountId}, ${digest}, 64, 'done')
        RETURNING id
      )
      INSERT INTO replays.match_uploads (match_id, upload_id) SELECT ${matchId}, id FROM upload
    `
  }

  const lists = () => ({ sql: database.sql, mapPictures: async () => new Map<string, string>() })
  const older = (input: Partial<MatchPageInput> = {}) => listOlderMatches(lists(), you, { limit: 20, ...input })

  async function idsOf(input: Partial<MatchPageInput> = {}): Promise<string[]> {
    const { matches } = await older(input)

    return matches.map((match) => match.id)
  }

  test('are the ones you uploaded, also when someone else did too, and nobody else’s', async () => {
    const yours = await stored({ listedAt: day(2) })
    const shared = await stored({ uploaders: [someone, you], listedAt: day(1) })

    await stored({ uploaders: [someone] })
    await stored({ uploaders: [] })

    expect(await idsOf()).toEqual([yours, shared])
  })

  test('leave out a match with a player’s id, which that player’s list has', async () => {
    await stored({ ids: [7, 8] })
    await stored({ ids: [7, 0] })

    expect(await idsOf()).toEqual([])
    expect(await hasOlderMatches(database.sql, you)).toBe(false)
  })

  test('are there only for whoever uploaded one', async () => {
    await stored()

    expect(await hasOlderMatches(database.sql, you)).toBe(true)
    expect(await hasOlderMatches(database.sql, someone)).toBe(false)
  })

  test('name their players without an id, with the side that won', async () => {
    await stored({ deaths: [3, 1] })

    const page = await older()

    const players = page.matches[0]?.players.map(({ name, brawlhallaId, isWinner }) => ({
      name,
      brawlhallaId,
      isWinner,
    }))

    expect(players).toEqual([
      { name: 'Player 1', brawlhallaId: null, isWinner: false },
      { name: 'Player 2', brawlhallaId: null, isWinner: true },
    ])

    expect(olderMatchesSchema.parse(page)).toEqual(page)
  })

  test('stay out of everyone’s matches', async () => {
    await stored()

    expect((await listRecentMatches(lists(), { limit: 20 })).matches).toEqual([])
  })

  test('come newest first, page by page, by the time each is listed at', async () => {
    const middle = await stored({ listedAt: day(2) })
    const oldest = await stored({ listedAt: day(1) })
    const newest = await stored({ listedAt: day(3) })

    const first = await older({ limit: 2 })
    const next = await older({ limit: 2, cursor: first.nextCursor ?? undefined })

    expect(first.matches.map((match) => match.id)).toEqual([newest, middle])
    expect(next.matches.map((match) => match.id)).toEqual([oldest])
    expect(next.nextCursor).toBeNull()
  })

  test('can be narrowed to a queue', async () => {
    const duel = await stored()
    const doubles = await stored({ ids: [0, 0, 0, 0], teams: [1, 1, 2, 2] })
    const freeForAll = await stored({ ids: [0, 0, 0, 0] })

    expect(await idsOf({ queue: '1v1' })).toEqual([duel])
    expect(await idsOf({ queue: '2v2' })).toEqual([doubles])
    expect(await idsOf({ queue: 'ffa' })).toEqual([freeForAll])
  })

  test('are found from your uploads, however many matches there are', async () => {
    await database.sql`
      INSERT INTO accounts.users (id) SELECT md5('user' || n)::uuid FROM generate_series(1, 1000) AS n
    `

    await database.sql`
      INSERT INTO replays.replay_files (digest, byte_size)
      SELECT 'sha256:' || lpad(to_hex(n), 64, '0'), 64 FROM generate_series(1, 10000) AS n
    `

    await database.sql`
      INSERT INTO replays.matches (id, digest, candidate_key, patch, format, build, map_id, map_name, mode_name,
        is_ranked, is_custom, has_teams, has_team_damage, duration_ms, is_reliable, failed_checks, unchecked, listed_at)
      SELECT md5(n::text)::uuid, 'sha256:' || lpad(to_hex(n), 64, '0'), 'key', '11.02', 1, 'dev-1', 1, 'Map', 'Stock',
        true, false, false, false, 180000, true, '[]', '[]', ${day(0)}::timestamptz - n * interval '1 hour'
      FROM generate_series(1, 10000) AS n
    `

    await database.sql`
      INSERT INTO replays.match_players (match_id, slot, brawlhalla_id, name, team, legend_id, legend_name,
        damage_dealt, damage_taken, kos, deaths, suicides, team_kos, clashes, dodges, air_dodges, jumps, air_jumps,
        dashes, dash_jumps, time_in_air_ms, time_on_ground_ms, time_on_wall_ms, weapons)
      SELECT md5(n::text)::uuid, slot, n + slot, 'Player', 0, 3, 'EMBER', 200, 200, 3, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
        0, 0, '{}'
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
      await hasOlderMatches(sql, you)
      await listOlderMatches({ ...lists(), sql }, you, { limit: 20 })
    })

    expect(statements).toHaveLength(2)

    for (const statement of statements) {
      const nodes = await genericPlanNodes(database.sql, statement)

      expect(nodes.filter((node) => node['Node Type'].includes('Seq Scan'))).toEqual([])
      expect(nodes.map((node) => node['Index Name'])).toContain('replays_uploads_account_created_idx')
    }
  })
})

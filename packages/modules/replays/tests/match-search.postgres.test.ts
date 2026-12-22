import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'bun:test'
import { randomUUID } from 'node:crypto'
import { accountsTestModules } from '@brawltome/accounts/testing'
import type { MatchListInput } from '@brawltome/contracts'
import type { TestDatabase } from '@brawltome/foundation/testing'
import { createTestDatabase } from '@brawltome/foundation/testing'
import { replaysModule } from '../index'
import { listPlayerMatches, listRecentMatches, readMatchRecord } from '../match-lists'
import { listOlderMatches } from '../older-matches'
import { fakeReplay } from './fixtures/replays'

const connectionString = process.env.DATABASE_URL
const you = 7
const start = Date.parse('2026-12-01T00:00:00.000Z')

type Legend = { id: number; name: string }
type StoredPlayer = { id?: number; name?: string; legend?: Legend }

type StoredMatch = {
  players?: StoredPlayer[]
  mapName?: string
  queue?: string
  daysAgo?: number
  uploader?: string
}

const raptor = { id: 17, name: 'RED RAPTOR' }
// the game's files call morgwyn this
const morgwyn = { id: 73, name: 'OATHBREAKER' }
const unknownLegend = { id: 9999, name: 'NEW LEGEND' }

describe.skipIf(!connectionString)('searching a list of matches', () => {
  let database: TestDatabase

  beforeAll(async () => {
    database = await createTestDatabase({ label: 'replays_search', modules: [...accountsTestModules, replaysModule] })
  }, 20_000)

  afterAll(async () => {
    await database?.drop()
  }, 20_000)

  beforeEach(async () => {
    await database.sql`TRUNCATE replays.matches, replays.replay_files CASCADE`
  })

  // the first player wins
  async function stored({ players = [{}, {}], mapName = 'Map', queue = '1v1', daysAgo = 0, uploader }: StoredMatch) {
    const { digest } = fakeReplay()
    const id = randomUUID()
    const listedAt = new Date(start - daysAgo * 24 * 60 * 60 * 1000)

    await database.sql`INSERT INTO replays.replay_files (digest, byte_size) VALUES (${digest}, 64)`

    await database.sql`
      INSERT INTO replays.matches (id, digest, candidate_key, patch, format, build, map_id, map_name, mode_name,
        is_ranked, is_custom, has_teams, has_team_damage, stocks, duration_ms, is_reliable, failed_checks, unchecked,
        listed_at, list_queue)
      VALUES (${id}, ${digest}, 'key', '11.02', 1, 'dev-1', 1, ${mapName}, 'Stock', true, false, false, false, 3, 180000,
        true, '[]', '[]', ${listedAt}, ${queue})
    `

    for (const [index, { id: brawlhallaId = you + index, name = 'Someone', legend = raptor }] of players.entries()) {
      await database.sql`
        INSERT INTO replays.match_players (match_id, slot, brawlhalla_id, name, team, legend_id, legend_name,
          damage_dealt, damage_taken, kos, deaths, suicides, team_kos, clashes, dodges, air_dodges, jumps, air_jumps,
          dashes, dash_jumps, time_in_air_ms, time_on_ground_ms, time_on_wall_ms, weapons)
        VALUES (${id}, ${index + 1}, ${brawlhallaId}, ${name}, 0, ${legend.id}, ${legend.name}, 200, 200, 3,
          ${index === 0 ? 1 : 3}, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, '{}')
      `
    }

    if (uploader) {
      await database.sql`
        WITH upload AS (
          INSERT INTO replays.uploads (account_id, digest, byte_size, status) VALUES (${uploader}, ${digest}, 64, 'done')
          RETURNING id
        )
        INSERT INTO replays.match_uploads (match_id, upload_id) SELECT ${id}, id FROM upload
      `
    }

    return id
  }

  const lists = () => ({ sql: database.sql, mapPictures: async () => new Map<string, string>() })
  const everyones = (input: Partial<MatchListInput>) => listRecentMatches(lists(), { limit: 20, ...input })
  const yours = (input: Partial<MatchListInput>) => listPlayerMatches(lists(), you, { limit: 20, ...input })
  const idsOf = (page: { matches: Array<{ id: string }> }) => page.matches.map((match) => match.id)
  const found = async (...q: string[]) => idsOf(await everyones({ q }))

  test('finds a word in a player’s name, a legend’s or the map’s, in any case', async () => {
    const byPlayer = await stored({ players: [{}, { name: 'Kelpo' }] })
    const byLegend = await stored({ players: [{ legend: morgwyn }, {}] })
    const byMap = await stored({ mapName: 'Mammoth Fortress' })

    expect(await found('KELP')).toEqual([byPlayer])
    expect(await found('morg')).toEqual([byLegend])
    expect(await found('fortress')).toEqual([byMap])
    expect(await found('nobody')).toEqual([])
  })

  test('goes by the name a legend is shown with, or the match’s own for one that is too new', async () => {
    await stored({ players: [{ legend: morgwyn }, {}] })
    const newer = await stored({ players: [{ legend: unknownLegend }, {}] })

    expect(await found('oathbreaker')).toEqual([])
    expect(await found('new', 'legend')).toEqual([newer])
  })

  test('needs every word, each in any of the names', async () => {
    const both = await stored({ players: [{ name: 'Kelpo' }, { legend: morgwyn }], mapName: 'Mammoth Fortress' })

    await stored({ players: [{ name: 'Kelpo' }, {}] })
    await stored({ mapName: 'Mammoth Fortress' })

    expect(await found('kelpo', 'morgwyn', 'mammoth')).toEqual([both])
  })

  test('takes a character that means anything to the database for itself', async () => {
    const [percent, underscore, backslash] = [
      await stored({ players: [{ name: '100%' }, {}] }),
      await stored({ players: [{ name: 'a_b' }, {}] }),
      await stored({ players: [{ name: String.raw`c\d` }, {}] }),
    ]

    await stored({ players: [{ name: 'axb cd 1000' }, {}] })

    expect(await found('%')).toEqual([percent])
    expect(await found('_')).toEqual([underscore])
    expect(await found('\\')).toEqual([backslash])
    expect(await found("'")).toEqual([])
  })

  test('goes on over pages and keeps to the queue', async () => {
    const duels = []

    for (const daysAgo of [0, 1, 2]) {
      duels.push(await stored({ mapName: 'Mammoth Fortress', daysAgo }))
      await stored({ daysAgo: daysAgo + 0.3 })
      await stored({ mapName: 'Mammoth Fortress', queue: '2v2', daysAgo: daysAgo + 0.5 })
    }

    const search: Partial<MatchListInput> = { q: ['mammoth'], queue: '1v1', limit: 2 }
    const first = await yours(search)
    const second = await yours({ ...search, cursor: first.nextCursor ?? undefined })

    expect([idsOf(first), idsOf(second), second.nextCursor]).toEqual([duels.slice(0, 2), duels.slice(2), null])
  })

  test('adds up everything it found of a player’s, whatever fits a page', async () => {
    const rival = { id: 8, name: 'Kelpo' }
    const self = { id: you }

    await stored({ players: [self, rival] })
    await stored({ players: [rival, self] })
    await stored({ players: [rival, self] })
    await stored({ players: [rival, self], queue: '2v2' })
    await stored({ players: [self, {}] })

    const record = await readMatchRecord(database.sql, you, { q: ['kelpo'], queue: '1v1' })

    expect(record).toMatchObject({ games: 3, wins: 1, draws: 0 })
  })

  test('neither finds nor counts a match its site keeps private', async () => {
    const shown = await stored({ players: [{ id: you }, { name: 'Kelpo' }], daysAgo: 1 })
    const hidden = await stored({ players: [{ id: you }, { name: 'Kelpo' }] })

    await database.sql`
      UPDATE replays.replay_files SET is_private = true
      WHERE digest = (SELECT digest FROM replays.matches WHERE id = ${hidden})
    `

    expect(await found('kelpo')).toEqual([shown])
    expect(idsOf(await yours({ q: ['kelpo'] }))).toEqual([shown])
    expect((await readMatchRecord(database.sql, you, { q: ['kelpo'] })).games).toBe(1)
  })

  test('finds a visitor’s older replays, and those only in their own list', async () => {
    const uploader = randomUUID()

    await database.sql`INSERT INTO accounts.users (id) VALUES (${uploader})`

    const old = await stored({ players: [{ id: 0, name: 'Kelpo' }, { id: 0 }], uploader })

    await stored({ players: [{ id: 0 }, { id: 0 }], uploader })

    expect(idsOf(await listOlderMatches(lists(), uploader, { limit: 20, q: ['kelpo'] }))).toEqual([old])
    expect(await found('kelpo')).toEqual([])
  })
})

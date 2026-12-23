import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import type { TestDatabase } from '@brawltome/foundation/testing'
import { createTestDatabase } from '@brawltome/foundation/testing'
import { queueModule } from '@brawltome/queue'
import postgres from 'postgres'
import { createPostgresLeaderboardPlayerNames, createPostgresPlayerDiscoverySource, playerModule } from '../index'

let database: TestDatabase
let connectionString = ''

beforeAll(async () => {
  database = await createTestDatabase({
    label: 'player_leaderboard_names',
    modules: [queueModule, playerModule],
  })

  connectionString = database.connectionString
}, 20_000)

afterAll(async () => {
  await database?.drop()
})

async function insertCareer(
  sql: ReturnType<typeof postgres>,
  brawlhallaId: number,
  name: string,
  observedAt: string,
  source: 'v0-player-snapshot' | 'legacy-v2' = 'v0-player-snapshot',
) {
  await sql`
    INSERT INTO players.career_profiles
      (brawlhalla_id, player_name, checked_at, last_success_at, snapshot_source, xp, level, xp_percentage,
       games, wins, match_time, damage_bomb, damage_mine, damage_spikeball, damage_sidekick,
       snowball_hits, bomb_kos, mine_kos, spikeball_kos, sidekick_kos, snowball_kos)
    VALUES
      (${brawlhallaId}, ${name}, ${observedAt}, ${observedAt}, ${source}, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
       0, 0, 0, 0, 0, 0)
  `
}

async function insertRanked(sql: ReturnType<typeof postgres>, brawlhallaId: number, name: string, observedAt: string) {
  await sql`
    INSERT INTO players.ranked_profiles
      (brawlhalla_id, player_name, checked_at, last_success_at, region, rating, peak_rating, tier, wins, games)
    VALUES (${brawlhallaId}, ${name}, ${observedAt}, ${observedAt}, 'EU', 2000, 2100, 'Diamond', 1, 2)
  `
}

describe('Player names observed on leaderboards', () => {
  test('propagates renamed known players and makes unseen players searchable idempotently', async () => {
    const control = postgres(connectionString, { max: 1 })
    const source = createPostgresPlayerDiscoverySource(database)
    const names = createPostgresLeaderboardPlayerNames(database)

    const outboxCount = async () =>
      Number((await control<Array<{ count: string }>>`SELECT count(*) AS count FROM players.discovery_outbox`)[0].count)

    const factsById = async () => new Map((await source.snapshot()).facts.map((fact) => [fact.brawlhallaId, fact]))

    try {
      await insertCareer(control, 100, 'Old Name', '2024-01-01T00:00:00Z', 'legacy-v2')
      await insertRanked(control, 101, 'Same Name', '2026-09-01T00:00:00Z')
      await insertCareer(control, 103, 'Müller', '2026-09-01T00:00:00Z')
      await insertCareer(control, 105, 'Fresh Career', '2026-10-05T12:00:00Z')
      await insertRanked(control, 107, 'Current V0', '2026-09-01T00:00:00Z')

      const before = await outboxCount()
      const firstScan = new Date('2026-10-05T00:00:00Z')

      await names.applyLeaderboardNames({
        observedAt: firstScan,
        players: [
          { brawlhallaId: 100, name: 'New Name' },
          { brawlhallaId: 100, name: 'New Name' },
          { brawlhallaId: 101, name: 'Same Name' },
          { brawlhallaId: 102, name: 'Unknown Climber' },
          { brawlhallaId: 103, name: 'MÃ¼ller' },
          { brawlhallaId: 104, name: 'Name unavailable #104' },
          { brawlhallaId: 105, name: 'Stale Board' },
          { brawlhallaId: 106, name: 'Player 106' },
          { brawlhallaId: 107, name: 'Cached Old' },
        ],
      })

      expect(await outboxCount()).toBeGreaterThan(before)

      let facts = await factsById()

      expect(facts.get(100)).toMatchObject({ name: 'New Name', aliases: ['Old Name'] })
      expect(facts.get(101)).toMatchObject({ name: 'Same Name', aliases: [] })
      expect(facts.get(102)).toMatchObject({ name: 'Unknown Climber', aliases: [], rating: null })
      expect(facts.get(103)).toMatchObject({ name: 'Müller', aliases: [] })
      expect(facts.has(104)).toBe(false)
      expect(facts.get(105)).toMatchObject({ name: 'Fresh Career' })
      expect(facts.has(106)).toBe(false)
      // a cached V1 name never replaces a live V0 name, but stays searchable as an alias
      expect(facts.get(107)).toMatchObject({ name: 'Current V0', aliases: ['Cached Old'] })

      const recordedAliases = await control<Array<{ brawlhalla_id: number; display_alias: string }>>`
        SELECT brawlhalla_id, display_alias FROM players.discovery_aliases ORDER BY brawlhalla_id, display_alias
      `

      expect([...recordedAliases]).toEqual([{ brawlhalla_id: 100, display_alias: 'Old Name' }])
      expect(await names.referenceById(100)).toEqual({ brawlhallaId: 100, name: 'New Name', observedAt: firstScan })

      const settled = await outboxCount()

      await names.applyLeaderboardNames({
        observedAt: new Date('2026-10-05T00:15:00Z'),
        players: [
          { brawlhallaId: 100, name: 'New Name' },
          { brawlhallaId: 102, name: 'Unknown Climber' },
          { brawlhallaId: 103, name: 'MÃ¼ller' },
        ],
      })

      await names.applyLeaderboardNames({
        observedAt: new Date('2026-09-01T00:00:00Z'),
        players: [{ brawlhallaId: 100, name: 'Ancient Name' }],
      })

      expect(await outboxCount()).toBe(settled)
      expect((await factsById()).get(100)).toMatchObject({ name: 'New Name' })

      await names.applyLeaderboardNames({
        observedAt: new Date('2026-10-05T00:30:00Z'),
        players: [{ brawlhallaId: 100, name: 'Newest Name' }],
      })

      facts = await factsById()
      expect(facts.get(100)?.name).toBe('Newest Name')
      expect(facts.get(100)?.aliases).toEqual(expect.arrayContaining(['New Name', 'Old Name']))
      expect(await names.referenceById(100)).toMatchObject({ name: 'Newest Name' })
      expect(await names.referenceById(104)).toBeNull()
    } finally {
      await control.end()
    }
  })

  test('fills in a name only for players without one, and the 1v1 board still replaces it', async () => {
    const control = postgres(connectionString, { max: 1 })
    const source = createPostgresPlayerDiscoverySource(database)
    const names = createPostgresLeaderboardPlayerNames(database)

    const nameById = async () => new Map((await source.snapshot()).facts.map((fact) => [fact.brawlhallaId, fact.name]))

    try {
      await insertRanked(control, 130, 'Ranked Name', '2026-09-01T00:00:00Z')
      await insertCareer(control, 131, 'Career Name', '2024-01-01T00:00:00Z', 'legacy-v2')
      await insertRanked(control, 134, 'Player 134', '2026-09-01T00:00:00Z')

      await names.applyLeaderboardNames({
        observedAt: new Date('2026-10-05T00:00:00Z'),
        players: [{ brawlhallaId: 132, name: 'Board Name' }],
      })

      const teamRows = [130, 131, 132, 133, 134].map((brawlhallaId) => ({
        brawlhallaId,
        name: `Team Name ${brawlhallaId}`,
      }))

      const later = new Date('2026-10-06T00:00:00Z')

      expect(await names.fillMissingLeaderboardNames({ observedAt: later, players: teamRows })).toEqual({ changed: 2 })
      expect(await names.fillMissingLeaderboardNames({ observedAt: later, players: teamRows })).toEqual({ changed: 0 })

      const filled = await nameById()

      expect([130, 131, 132, 133, 134].map((id) => filled.get(id))).toEqual([
        'Ranked Name',
        'Career Name',
        'Board Name',
        'Team Name 133',
        'Team Name 134',
      ])

      await names.applyLeaderboardNames({
        observedAt: new Date('2026-10-07T00:00:00Z'),
        players: [{ brawlhallaId: 133, name: 'Current Name' }],
      })

      expect((await nameById()).get(133)).toBe('Current Name')
    } finally {
      await control.end()
    }
  })

  test('keeps the previous leaderboard name searchable when a live V0 name stays canonical', async () => {
    const control = postgres(connectionString, { max: 1 })
    const source = createPostgresPlayerDiscoverySource(database)
    const names = createPostgresLeaderboardPlayerNames(database)

    try {
      await insertRanked(control, 110, 'Current V0', '2026-09-01T00:00:00Z')

      await names.applyLeaderboardNames({
        observedAt: new Date('2026-10-05T01:00:00Z'),
        players: [{ brawlhallaId: 110, name: 'Old Board' }],
      })

      await names.applyLeaderboardNames({
        observedAt: new Date('2026-10-05T01:15:00Z'),
        players: [{ brawlhallaId: 110, name: 'New Board' }],
      })

      const fact = (await source.snapshot()).facts.find((candidate) => candidate.brawlhallaId === 110)

      expect(fact?.name).toBe('Current V0')
      expect(fact?.aliases).toEqual(expect.arrayContaining(['Old Board', 'New Board']))
      expect(fact?.aliases).not.toContain('Current V0')

      const recorded = await control<Array<{ display_alias: string }>>`
        SELECT display_alias FROM players.discovery_aliases WHERE brawlhalla_id = 110
      `

      expect(recorded.map((row) => row.display_alias)).toEqual(['Old Board'])
    } finally {
      await control.end()
    }
  })

  // legacy-imported careers are not live V0 names, so a full board renames all of them
  test('applies a full leaderboard generation of renamed players in bounded statements', async () => {
    const control = postgres(connectionString, { max: 1 })
    const names = createPostgresLeaderboardPlayerNames(database)

    try {
      await control`
        INSERT INTO players.career_profiles
          (brawlhalla_id, player_name, checked_at, last_success_at, snapshot_source, xp, level, xp_percentage, games,
           wins, match_time, damage_bomb, damage_mine, damage_spikeball, damage_sidekick, snowball_hits, bomb_kos,
           mine_kos, spikeball_kos, sidekick_kos, snowball_kos)
        SELECT identity, 'Career ' || identity, '2026-09-01T00:00:00Z', '2026-09-01T00:00:00Z', 'legacy-v2',
               0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0
        FROM generate_series(1000000, 1019999) AS identity
      `

      const players = Array.from({ length: 20_000 }, (_, index) => ({
        brawlhallaId: 1_000_000 + index,
        name: `Board ${index}`,
      }))

      await expect(
        names.applyLeaderboardNames({ observedAt: new Date('2026-10-05T00:00:00Z'), players }),
      ).resolves.toEqual({ changed: 20_000 })

      await expect(
        names.applyLeaderboardNames({ observedAt: new Date('2026-10-05T00:15:00Z'), players }),
      ).resolves.toEqual({ changed: 0 })

      const [counts] = await control<Array<{ aliases: number; events: number }>>`
        SELECT
          (SELECT count(*)::integer FROM players.discovery_aliases WHERE brawlhalla_id >= 1000000) AS aliases,
          (SELECT count(*)::integer FROM players.discovery_outbox WHERE brawlhalla_id >= 1000000) AS events
      `

      expect(counts).toEqual({ aliases: 20_000, events: 20_000 })
    } finally {
      await control.end()
    }
  }, 30_000)
})

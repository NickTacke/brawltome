import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import type { TestDatabase } from '@brawltome/foundation/testing'
import { createTestDatabase } from '@brawltome/foundation/testing'
import postgres from 'postgres'
import { createPostgresPlayerDiscoverySource } from '../index'
import { readPlayerFacts } from './fixtures/player-facts'
import { playerTestModules } from './test-modules'

let database: TestDatabase
let connectionString = ''

beforeAll(async () => {
  database = await createTestDatabase({
    label: 'player_discovery_snapshot',
    modules: playerTestModules,
  })

  connectionString = database.connectionString
}, 20_000)

afterAll(async () => {
  await database?.drop()
})

function range(first: number, last: number, step = 1): number[] {
  const ids: number[] = []

  for (let id = first; id <= last; id += step) {
    ids.push(id)
  }

  return ids
}

// each table holds a dense block of ids, so a page can come from one table alone, and 1000 is in all five
const rankedIds = range(1, 1_500)
const careerIds = range(1_000, 2_200, 2)
const leaderboardIds = [1_000, ...range(2_001, 2_600)]
const legacyIds = [1_000, ...range(3, 2_600, 7).filter((id) => id !== 1_000)]
const profileLegacyIds = [1_000, ...range(5_000, 5_300)]

describe('Player discovery snapshot stream', () => {
  test('streams every id once, in order, across pages, with the facts of every table', async () => {
    const control = postgres(connectionString, { max: 1 })
    const source = createPostgresPlayerDiscoverySource(database)
    const archiveChecksum = 'a'.repeat(64)

    try {
      await control`
        INSERT INTO players.ranked_profiles
          (brawlhalla_id, player_name, checked_at, last_success_at, region, rating, peak_rating, tier, wins, games)
        SELECT id, 'Ranked ' || id, now(), now(), 'EU', 2000, 2100, 'Diamond', 1, 2
        FROM unnest(${rankedIds}::integer[]) AS id
      `

      await control`
        INSERT INTO players.career_profiles
          (brawlhalla_id, player_name, checked_at, last_success_at, xp, level, xp_percentage,
           games, wins, match_time, damage_bomb, damage_mine, damage_spikeball, damage_sidekick,
           snowball_hits, bomb_kos, mine_kos, spikeball_kos, sidekick_kos, snowball_kos)
        SELECT id, 'Career ' || id, now(), now(), 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0
        FROM unnest(${careerIds}::integer[]) AS id
      `

      await control`
        INSERT INTO players.leaderboard_name_observations (brawlhalla_id, player_name, observed_at)
        SELECT id, 'Leaderboard ' || id, now() FROM unnest(${leaderboardIds}::integer[]) AS id
      `

      await control`
        INSERT INTO players.legacy_discovery_profiles
          (brawlhalla_id, player_name, region, rating, view_count, observed_at, archive_checksum)
        SELECT id, 'Legacy ' || id, 'US-E', 1700, 1, now(), ${archiveChecksum}
        FROM unnest(${legacyIds}::integer[]) AS id
      `

      await control`
        INSERT INTO players.legacy_profile_discovery
          (brawlhalla_id, player_name, rating, best_legend, observed_at, archive_checksum)
        SELECT id, 'Profile ' || id, 1600, NULL, now(), ${archiveChecksum}
        FROM unnest(${profileLegacyIds}::integer[]) AS id
      `

      const expectedIds = [
        ...new Set([...rankedIds, ...careerIds, ...leaderboardIds, ...legacyIds, ...profileLegacyIds]),
      ].sort((left, right) => left - right)

      const streamed = await readPlayerFacts(source)

      expect(streamed.map((fact) => fact.brawlhallaId)).toEqual(expectedIds)

      const factsById = new Map(streamed.map((fact) => [fact.brawlhallaId, fact]))

      // an id that only one table holds, for each of the five
      expect(factsById.get(1)).toMatchObject({ name: 'Ranked 1', region: 'EU', rating: 2000 })
      expect(factsById.get(1_515)).toMatchObject({ name: 'Legacy 1515', region: 'US-E', rating: 1700 })
      expect(factsById.get(2_200)).toMatchObject({ name: 'Career 2200' })
      expect(factsById.get(2_599)).toMatchObject({ name: 'Leaderboard 2599' })
      expect(factsById.get(5_300)).toMatchObject({ name: 'Profile 5300', rating: 1600 })
    } finally {
      await control.end()
    }
  })
})

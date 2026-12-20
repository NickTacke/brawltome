import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import type { TestDatabase } from '@brawltome/foundation/testing'
import { createTestDatabase } from '@brawltome/foundation/testing'
import { queueModule } from '@brawltome/queue'
import postgres from 'postgres'
import type { PlayerDiscoveryFact } from '../index'
import { createPostgresPlayerDiscoverySource, playerModule } from '../index'

let database: TestDatabase
let connectionString = ''

beforeAll(async () => {
  database = await createTestDatabase({
    label: 'player_discovery_snapshot',
    modules: [queueModule, playerModule],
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
  test('streams every id once, in order, across pages, with the same facts as the full snapshot', async () => {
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

      const full = await source.snapshot()

      if (!source.withSnapshot) {
        throw new Error('Expected streaming Player snapshot')
      }

      const streamed = await source.withSnapshot(async (snapshot) => {
        const facts: PlayerDiscoveryFact[] = []

        for await (const fact of snapshot.facts()) {
          facts.push(fact)
        }

        return facts
      })

      expect(streamed.map((fact) => fact.brawlhallaId)).toEqual(expectedIds)
      expect(streamed).toEqual(full.facts)
    } finally {
      await control.end()
    }
  })
})

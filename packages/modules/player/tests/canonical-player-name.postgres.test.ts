import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import type { TestDatabase } from '@brawltome/foundation/testing'
import { createTestDatabase } from '@brawltome/foundation/testing'
import postgres from 'postgres'
import { createPostgresCareerPlayers, createPostgresPlayerDiscoverySource, createPostgresRankedPlayers } from '../index'
import { playerFactsById } from './fixtures/player-facts'
import { insertCareer, insertRanked } from './fixtures/profiles'
import { playerTestModules } from './test-modules'

let database: TestDatabase
let connectionString = ''

beforeAll(async () => {
  database = await createTestDatabase({
    label: 'player_canonical_name',
    modules: playerTestModules,
  })

  connectionString = database.connectionString
}, 20_000)

afterAll(async () => {
  await database?.drop()
})

describe('canonical Player names', () => {
  test('canonical discovery names follow the most recent profile observation', async () => {
    const control = postgres(connectionString, { max: 1 })
    const source = createPostgresPlayerDiscoverySource(database)
    const ranked = createPostgresRankedPlayers(database)
    const career = createPostgresCareerPlayers(database)

    try {
      await insertCareer(control, 201, 'Imported Legacy', '2024-01-01T00:00:00Z', 'legacy-v2')
      await insertRanked(control, 201, 'Fresh Ranked', '2026-10-05T12:00:00Z')
      await insertCareer(control, 202, 'Fresh Career', '2026-10-05T12:00:00Z')
      await insertRanked(control, 202, 'Older Ranked', '2026-10-01T00:00:00Z')

      const facts = await playerFactsById(source)

      expect(facts.get(201)).toMatchObject({ name: 'Fresh Ranked', aliases: ['Imported Legacy'] })
      expect(facts.get(202)).toMatchObject({ name: 'Fresh Career', aliases: ['Older Ranked'] })

      expect(await ranked.referenceById(201)).toMatchObject({
        name: 'Fresh Ranked',
        observedAt: new Date('2026-10-05T12:00:00Z'),
      })

      expect(await career.referenceById(201)).toMatchObject({
        name: 'Imported Legacy',
        observedAt: new Date('2024-01-01T00:00:00Z'),
      })
    } finally {
      await control.end()
    }
  })
})

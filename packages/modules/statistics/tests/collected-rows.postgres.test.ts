import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import type { TestDatabase } from '@brawltome/foundation/testing'
import { createTestDatabase } from '@brawltome/foundation/testing'
import { playerModule } from '@brawltome/player'
import { queueModule } from '@brawltome/queue'
import { statisticsModule } from '../index'
import { insertCollectedRun } from './season-legend-fixtures'

// the old collector is gone, so what it stored can't be collected again
const everyChange = ['delete', 'truncate', 'update']

const guardedTables = {
  // sealing a snapshot updates it, and another trigger refuses every other update
  career_weapon_usage_snapshots: ['delete', 'truncate'],
  career_weapon_usage_rows: everyChange,
  career_weapon_usage_scopes: everyChange,
  cohort_generations: everyChange,
  cohort_members: everyChange,
  cohorts: everyChange,
  collection_attempts: everyChange,
  collection_operations: everyChange,
  legend_meta_publication_decisions: everyChange,
  legend_meta_publication_operations: everyChange,
  observations: everyChange,
  publication_decisions: everyChange,
  publication_operations: everyChange,
}

let database: TestDatabase

beforeAll(async () => {
  database = await createTestDatabase({
    label: 'statistics_collected_rows',
    modules: [queueModule, playerModule, statisticsModule],
  })

  await insertCollectedRun(database, {
    players: [{ brawlhallaId: 1, observedAt: '2026-12-10T12:00:00Z', legends: [{ legendId: 3, games: 20, wins: 10 }] }],
  })
}, 20_000)

afterAll(async () => {
  await database?.drop()
}, 20_000)

// what each table refuses by a trigger of its own. a truncate that cascades would also fail on another table's
async function readGuards(): Promise<Record<string, string[]>> {
  const rows = await database.sql<Array<{ table: string; events: string[] }>>`
    SELECT guarded.relname AS "table", array_agg(DISTINCT event.name ORDER BY event.name) AS events
    FROM pg_trigger guard
    JOIN pg_class guarded ON guarded.oid = guard.tgrelid
    JOIN (VALUES ('delete', 8), ('update', 16), ('truncate', 32)) AS event (name, bit) ON guard.tgtype & event.bit > 0
    WHERE guard.tgfoid = 'statistics.reject_immutable_change'::regproc AND guard.tgenabled = 'O'
    GROUP BY guarded.relname
  `

  return Object.fromEntries(rows.map(({ table, events }) => [table, events]))
}

describe('the rows of the old collector', () => {
  test('every table refuses changes by a trigger of its own', async () => {
    expect(await readGuards()).toEqual(guardedTables)
  })

  test("an observation can't be changed, deleted or truncated", async () => {
    const { sql } = database

    const attempts = [
      async () => sql`UPDATE statistics.observations SET evidence_version = 2`,
      async () => sql`DELETE FROM statistics.observations`,
      async () => sql`TRUNCATE statistics.observations`,
    ]

    for (const attempt of attempts) {
      await expect(attempt()).rejects.toThrow('statistics cohort evidence is immutable')
    }

    const [stored] = await sql<Array<{ count: number }>>`SELECT count(*)::int AS count FROM statistics.observations`

    expect(stored?.count).toBe(1)
  })
})

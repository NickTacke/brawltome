import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import type { TestDatabase } from '@brawltome/foundation/testing'
import { createTestDatabase, expectTablesMatchDatabase } from '@brawltome/foundation/testing'
import { is } from 'drizzle-orm'
import { getTableConfig, PgTable } from 'drizzle-orm/pg-core'
import * as refreshOperationsTables from '../db/tables'
import { queueModule } from '../index'

// a queue-only test database keeps these here; only the owners' migrations move them
const movedToOwnerModules = new Set([
  'leaderboard_deep_crawl_mode_progress',
  'leaderboard_deep_crawl_progress',
  'leaderboard_effects',
  'primary_monitoring_reconciliation',
  'proof_effects',
  'statistics_collection_effects',
  'statistics_collection_seals',
  'statistics_legend_meta_publication_effects',
  'statistics_publication_effects',
])

const tables = Object.values(refreshOperationsTables).flatMap((value) => (is(value, PgTable) ? [value] : []))

let database: TestDatabase

beforeAll(async () => {
  database = await createTestDatabase({ label: 'refresh_operations_tables', modules: [queueModule] })
}, 20_000)

afterAll(async () => {
  await database?.drop()
}, 20_000)

describe('refresh operations drizzle tables', () => {
  test('match the migrated database', async () => {
    await expectTablesMatchDatabase(database, tables)
  })

  test('cover every queue table', async () => {
    const rows = await database.sql<Array<{ name: string }>>`
      SELECT table_name AS name FROM information_schema.tables
      WHERE table_schema = 'queue' AND table_type = 'BASE TABLE'
      ORDER BY table_name
    `

    const databaseTables = rows.map(({ name }) => name).filter((name) => !movedToOwnerModules.has(name))
    const modelledTables = tables.map((table) => getTableConfig(table).name).sort()

    expect(modelledTables).toEqual(databaseTables)
  })
})

import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import type { TestDatabase } from '@brawltome/foundation/testing'
import { createTestDatabase, expectTablesMatchDatabase } from '@brawltome/foundation/testing'
import { is } from 'drizzle-orm'
import { getTableConfig, PgTable } from 'drizzle-orm/pg-core'
import * as replayApiTables from '../db/tables'
import { replayApiTablesOnly } from './own-tables'

const tables = Object.values(replayApiTables).flatMap((value) => (is(value, PgTable) ? [value] : []))
const connectionString = process.env.DATABASE_URL

describe.skipIf(!connectionString)('replay-api drizzle tables', () => {
  let database: TestDatabase

  beforeAll(async () => {
    database = await createTestDatabase({ label: 'replay_api_tables', modules: [replayApiTablesOnly] })
  }, 20_000)

  afterAll(async () => {
    await database?.drop()
  }, 20_000)

  test('match the migrated database', async () => {
    await expectTablesMatchDatabase(database, tables)
  })

  test('cover every replay-api table', async () => {
    const rows = await database.sql<Array<{ name: string }>>`
      SELECT table_name AS name FROM information_schema.tables
      WHERE table_schema = 'replay_api' AND table_type = 'BASE TABLE'
      ORDER BY table_name
    `

    const modelledTables = tables.map((table) => getTableConfig(table).name).sort()

    expect(modelledTables).toEqual(rows.map(({ name }) => name))
  })
})

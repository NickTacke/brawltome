import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import type { TestDatabase } from '@brawltome/foundation/testing'
import { createTestDatabase, expectTablesMatchDatabase } from '@brawltome/foundation/testing'
import { getTableConfig } from 'drizzle-orm/pg-core'
import { clients, keys } from '../db/tables'
import { apiKeysTestModules } from './test-modules'

const tables = [clients, keys]
const connectionString = process.env.DATABASE_URL

describe.skipIf(!connectionString)('api-keys drizzle tables', () => {
  let database: TestDatabase

  beforeAll(async () => {
    database = await createTestDatabase({ label: 'api_keys_tables', modules: apiKeysTestModules })
  }, 20_000)

  afterAll(async () => {
    await database?.drop()
  }, 20_000)

  test('match the migrated database', async () => {
    await expectTablesMatchDatabase(database, tables)
  })

  test('cover every table of the module', async () => {
    const rows = await database.sql<Array<{ name: string }>>`
      SELECT table_name AS name FROM information_schema.tables
      WHERE table_schema = 'api_keys' AND table_type = 'BASE TABLE'
      ORDER BY table_name
    `

    expect(tables.map((table) => getTableConfig(table).name).sort()).toEqual(rows.map(({ name }) => name))
  })
})

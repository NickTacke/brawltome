import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import type { TestDatabase } from '@brawltome/foundation/testing'
import { createTestDatabase, expectTablesMatchDatabase } from '@brawltome/foundation/testing'
import { is } from 'drizzle-orm'
import { getTableConfig, PgTable } from 'drizzle-orm/pg-core'
import * as clientTables from '../../db/clients/tables'
import { replaysTestModules } from '../testing'

// its keys are in api-keys now. nothing reads it any more, and a later migration drops it
const unmodelledTables = new Set(['clients'])

const tables = Object.values(clientTables).flatMap((value) => (is(value, PgTable) ? [value] : []))
const connectionString = process.env.DATABASE_URL

describe.skipIf(!connectionString)('drizzle tables of the clients', () => {
  let database: TestDatabase

  beforeAll(async () => {
    database = await createTestDatabase({ label: 'replays_client_tables', modules: replaysTestModules })
  }, 20_000)

  afterAll(async () => {
    await database?.drop()
  }, 20_000)

  test('match the migrated database', async () => {
    await expectTablesMatchDatabase(database, tables)
  })

  test('cover every client table the code uses', async () => {
    const rows = await database.sql<Array<{ name: string }>>`
      SELECT table_name AS name FROM information_schema.tables
      WHERE table_schema = 'replay_api' AND table_type = 'BASE TABLE'
      ORDER BY table_name
    `

    const usedTables = rows.map(({ name }) => name).filter((name) => !unmodelledTables.has(name))
    const modelledTables = tables.map((table) => getTableConfig(table).name).sort()

    expect(modelledTables).toEqual(usedTables)
  })
})

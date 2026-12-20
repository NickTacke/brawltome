import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import type { TestDatabase } from '@brawltome/foundation/testing'
import { createTestDatabase, expectTablesMatchDatabase } from '@brawltome/foundation/testing'
import { queueModule } from '@brawltome/queue'
import postgres from 'postgres'
import { proofEffects } from '../db/proof-effects'
import { accountsModule } from '../index'

let database: TestDatabase

beforeAll(async () => {
  database = await createTestDatabase({ label: 'accounts_tables', modules: [queueModule, accountsModule] })
}, 20_000)

afterAll(async () => {
  await database?.drop()
}, 20_000)

describe('accounts drizzle tables', () => {
  test('proof effects match the migrated database', async () => {
    await expectTablesMatchDatabase(database, [proofEffects])
  })

  test('the old preferences table is gone', async () => {
    const control = postgres(database.connectionString, { max: 1 })

    try {
      const [row] = await control`SELECT to_regclass('accounts.preferences')::text AS name`

      expect(row?.name).toBeNull()
    } finally {
      await control.end()
    }
  })
})

import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import type { TestDatabase } from '@brawltome/foundation/testing'
import { createTestDatabase } from '@brawltome/foundation/testing'
import { migrationModules } from '../src/modules'

let database: TestDatabase

beforeAll(async () => {
  database = await createTestDatabase({ label: 'queue_key_indexes', modules: migrationModules })
}, 60_000)

afterAll(async () => {
  await database?.drop()
})

describe('foreign keys into the queue schema', () => {
  // deleting a queue row checks every key that points at it, and a key with no index reads its whole table per row
  test('each has an index that leads with its columns', async () => {
    const unindexed = await database.sql<Array<{ key: string }>>`
      SELECT format('%s.%s', key.conrelid::regclass, key.conname) AS key
      FROM pg_constraint key
      JOIN pg_class referenced ON referenced.oid = key.confrelid
      JOIN pg_attribute first_column ON first_column.attrelid = key.conrelid AND first_column.attnum = key.conkey[1]
      WHERE key.contype = 'f'
        AND referenced.relnamespace = 'queue'::regnamespace
        AND NOT EXISTS (
          SELECT 1
          FROM pg_index candidate
          WHERE candidate.indrelid = key.conrelid
            AND (candidate.indkey::int2[])[0:cardinality(key.conkey) - 1] = key.conkey
            -- a lookup by key value never matches a null, so an index of the non-null keys serves it
            AND (
              candidate.indpred IS NULL
              OR pg_get_expr(candidate.indpred, candidate.indrelid) = format('(%I IS NOT NULL)', first_column.attname)
            )
        )
      ORDER BY 1
    `

    expect(unindexed.map(({ key }) => key)).toEqual([])
  })
})

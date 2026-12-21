import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import type { TestDatabase } from '@brawltome/foundation/testing'
import { captureStatements, createTestDatabase, genericPlanNodes } from '@brawltome/foundation/testing'
import { listAwaitingBinding, queueModule } from '@brawltome/queue'

let database: TestDatabase

beforeAll(async () => {
  database = await createTestDatabase({ label: 'queue_awaiting_binding', modules: [queueModule] })
})

afterAll(async () => {
  await database?.drop()
})

describe('listAwaitingBinding', () => {
  test('reads the awaiting_binding index, not the finished operations, in a generic plan', async () => {
    await database.sql`
      INSERT INTO queue.operations
        (id, effect_operation_id, kind, dedupe_key, operation_key, payload, provenance, status, max_attempts,
         completed_at)
      SELECT id, id, 'statistics-ranked-collection', id::text, id::text, '{}', '{}', 'succeeded', 1, clock_timestamp()
      FROM (SELECT gen_random_uuid() AS id FROM generate_series(1, 10000)) AS finished
    `

    await database.sql`ANALYZE queue.operations`

    const [statement] = await captureStatements(database.connectionString, (capturing) =>
      listAwaitingBinding(capturing, {
        kinds: ['statistics-ranked-collection', 'statistics-lifetime-collection'],
        limit: 500,
      }),
    )

    const nodes = await genericPlanNodes(database.sql, statement)

    expect(nodes.filter((node) => node['Node Type'].includes('Seq Scan'))).toEqual([])
    expect(nodes.some((node) => node['Index Name'] === 'refresh_operations_awaiting_binding')).toBe(true)
  })
})

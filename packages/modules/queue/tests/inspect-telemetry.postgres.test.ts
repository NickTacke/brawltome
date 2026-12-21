import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import type { TestDatabase } from '@brawltome/foundation/testing'
import { captureStatements, createTestDatabase, genericPlanNodes } from '@brawltome/foundation/testing'
import { createPostgresRefreshOperations, queueModule } from '@brawltome/queue'

let database: TestDatabase

beforeAll(async () => {
  database = await createTestDatabase({ label: 'queue_inspect_telemetry', modules: [queueModule] })
})

afterAll(async () => {
  await database?.drop()
})

describe('inspectTelemetry', () => {
  test('counts dead letters from the dead-letter index, not the finished operations, in a generic plan', async () => {
    await database.sql`
      INSERT INTO queue.operations
        (id, effect_operation_id, kind, dedupe_key, operation_key, payload, provenance, status, max_attempts,
         completed_at, last_error)
      SELECT id, id, 'proof', id::text, id::text, '{}', '{}',
             CASE WHEN n % 100 = 0 THEN 'dead_letter' ELSE 'succeeded' END, 1, clock_timestamp(),
             CASE WHEN n % 100 = 0 THEN '{"code": "source_failed"}'::jsonb END
      FROM (SELECT gen_random_uuid() AS id, n FROM generate_series(1, 10000) AS n) AS finished
    `

    await database.sql`ANALYZE queue.operations`

    const statements = await captureStatements(database.connectionString, (capturing) =>
      createPostgresRefreshOperations({ database: capturing }, { operationKinds: [] }).inspectTelemetry(),
    )

    const deadLetterCount = statements.find((statement) => statement.includes("status = 'dead_letter'"))

    expect(deadLetterCount).toBeDefined()

    const nodes = await genericPlanNodes(database.sql, deadLetterCount ?? '')

    const operationScans = nodes.filter(
      (node) => node['Node Type'].includes('Seq Scan') && node['Relation Name'] === 'operations',
    )

    expect(operationScans).toEqual([])
    expect(nodes.some((node) => node['Index Name'] === 'refresh_operations_dead_letters')).toBe(true)
  })
})

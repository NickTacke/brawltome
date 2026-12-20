import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import type { Database } from '@brawltome/foundation'
import type { TestDatabase } from '@brawltome/foundation/testing'
import { createTestDatabase } from '@brawltome/foundation/testing'
import { listAwaitingBinding, queueModule, statisticsCollectionKinds } from '@brawltome/queue'
import { drizzle } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'

type PlanNode = {
  'Node Type': string
  'Relation Name'?: string
  'Index Name'?: string
  Plans?: PlanNode[]
}

let database: TestDatabase

beforeAll(async () => {
  database = await createTestDatabase({ label: 'queue_awaiting_binding', modules: [queueModule] })
})

afterAll(async () => {
  await database?.drop()
})

function collectPlanNodes(node: PlanNode): PlanNode[] {
  return [node, ...(node.Plans ?? []).flatMap(collectPlanNodes)]
}

// the statements a call sends, as postgres.js prepares them; without fetch_types the client's own pg_type lookup
// is not among them
async function captureStatements(run: (database: Database) => Promise<unknown>): Promise<string[]> {
  const statements: string[] = []

  const client = postgres(database.connectionString, {
    max: 1,
    fetch_types: false,
    debug: (_, query) => statements.push(query),
  })

  try {
    await run({ sql: client, db: drizzle(client), close: () => client.end() })
  } finally {
    await client.end()
  }

  return statements
}

describe('listAwaitingBinding', () => {
  // postgres.js prepares every statement, and Postgres may run a prepared statement on a generic plan after five runs
  test('reads the awaiting_binding index, not the finished operations, in a generic plan', async () => {
    await database.sql`
      INSERT INTO queue.operations
        (id, effect_operation_id, kind, dedupe_key, operation_key, payload, provenance, status, max_attempts,
         completed_at)
      SELECT id, id, 'statistics-ranked-collection', id::text, id::text, '{}', '{}', 'succeeded', 1, clock_timestamp()
      FROM (SELECT gen_random_uuid() AS id FROM generate_series(1, 10000)) AS finished
    `

    await database.sql`ANALYZE queue.operations`

    const [statement] = await captureStatements((capturing) =>
      listAwaitingBinding(capturing, { kinds: statisticsCollectionKinds, limit: 500 }),
    )

    const [{ 'QUERY PLAN': plan }] = await database.sql.unsafe<Array<{ 'QUERY PLAN': Array<{ Plan: PlanNode }> }>>(
      `EXPLAIN (GENERIC_PLAN, FORMAT JSON) ${statement}`,
    )

    const nodes = collectPlanNodes(plan[0].Plan)

    expect(nodes.filter((node) => node['Node Type'].includes('Seq Scan'))).toEqual([])
    expect(nodes.some((node) => node['Index Name'] === 'refresh_operations_awaiting_binding')).toBe(true)
  })
})

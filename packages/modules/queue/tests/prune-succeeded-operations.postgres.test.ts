import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'bun:test'
import { randomUUID } from 'node:crypto'
import type { TestDatabase } from '@brawltome/foundation/testing'
import { captureStatements, createTestDatabase, genericPlanNodes } from '@brawltome/foundation/testing'
import { createPostgresRefreshOperations, queueModule } from '@brawltome/queue'

let database: TestDatabase

beforeAll(async () => {
  database = await createTestDatabase({ label: 'queue_prune_succeeded', modules: [queueModule] })
})

afterAll(async () => {
  await database?.drop()
})

// the plan test's rows stay, since deleting 10,000 of them outlasts a test's timeout on CI. dead letter actions can't
// be deleted, so the replays they record stay too
const planFixtureKind = 'leaderboard-deep-crawl'

beforeEach(async () => {
  await database.sql`
    DELETE FROM queue.operations operation
    WHERE operation.status = 'succeeded'
      AND operation.kind <> ${planFixtureKind}
      AND NOT EXISTS (SELECT 1 FROM queue.dead_letter_actions action WHERE action.replay_operation_id = operation.id)
  `
})

type SeedOperation = {
  kind: string
  status?: 'succeeded' | 'dead_letter'
  completedDaysAgo: number
  effectOperationId?: string
  replayedFromOperationId?: string
}

async function seedOperation(operation: SeedOperation): Promise<string> {
  const id = randomUUID()

  await database.sql`
    INSERT INTO queue.operations
      (id, effect_operation_id, replayed_from_operation_id, kind, dedupe_key, operation_key, payload, provenance,
       status, max_attempts, completed_at)
    VALUES (
      ${id}, ${operation.effectOperationId ?? id}, ${operation.replayedFromOperationId ?? null}, ${operation.kind},
      ${id}, ${id}, '{}', '{}', ${operation.status ?? 'succeeded'}, 1,
      now() - make_interval(days => ${operation.completedDaysAgo})
    )
  `

  return id
}

async function remainingIds(ids: readonly string[]): Promise<string[]> {
  const rows = await database.sql<Array<{ id: string }>>`
    SELECT id FROM queue.operations WHERE id = ANY(${ids}::uuid[])
  `

  return rows.map(({ id }) => id).sort()
}

const operations = () => createPostgresRefreshOperations({ database }, { operationKinds: [] })

describe('pruneSucceededOperations', () => {
  test('deletes succeeded operations older than their kind window and counts them per kind', async () => {
    const expired = await seedOperation({ kind: 'player-discovery-projection', completedDaysAgo: 8 })
    const recent = await seedOperation({ kind: 'player-discovery-projection', completedDaysAgo: 6 })
    const longerWindow = await seedOperation({ kind: 'interactive-player-refresh', completedDaysAgo: 8 })
    const keptForever = await seedOperation({ kind: 'statistics-publication', completedDaysAgo: 400 })

    const deadLetter = await seedOperation({
      kind: 'player-discovery-projection',
      status: 'dead_letter',
      completedDaysAgo: 400,
    })

    const deleted = await operations().pruneSucceededOperations(
      [
        { kind: 'player-discovery-projection', keepDays: 7 },
        { kind: 'interactive-player-refresh', keepDays: 30 },
      ],
      100,
    )

    expect([...deleted]).toEqual([['player-discovery-projection', 1]])

    expect(await remainingIds([expired, recent, longerWindow, keptForever, deadLetter])).toEqual(
      [recent, longerWindow, keptForever, deadLetter].sort(),
    )
  })

  test('deletes the oldest first, up to the limit', async () => {
    const oldest = await seedOperation({ kind: 'esports-refresh', completedDaysAgo: 30 })
    const older = await seedOperation({ kind: 'esports-refresh', completedDaysAgo: 20 })
    const old = await seedOperation({ kind: 'esports-refresh', completedDaysAgo: 10 })

    await operations().pruneSucceededOperations([{ kind: 'esports-refresh', keepDays: 7 }], 2)

    expect(await remainingIds([oldest, older, old])).toEqual([old])
  })

  test('keeps an original while a replay points at it, and deletes it once the replay is gone', async () => {
    const original = await seedOperation({ kind: 'clan-refresh', completedDaysAgo: 20 })

    const replay = await seedOperation({
      kind: 'clan-refresh',
      completedDaysAgo: 10,
      effectOperationId: original,
      replayedFromOperationId: original,
    })

    const retention = [{ kind: 'clan-refresh', keepDays: 7 }]

    await operations().pruneSucceededOperations(retention, 100)

    expect(await remainingIds([original, replay])).toEqual([original])

    await operations().pruneSucceededOperations(retention, 100)

    expect(await remainingIds([original])).toEqual([])
  })

  test('keeps a replay that a dead letter action records', async () => {
    const deadLetter = await seedOperation({ kind: 'clan-refresh', status: 'dead_letter', completedDaysAgo: 20 })

    const replay = await seedOperation({
      kind: 'clan-refresh',
      completedDaysAgo: 10,
      effectOperationId: deadLetter,
      replayedFromOperationId: deadLetter,
    })

    await database.sql`
      INSERT INTO queue.dead_letter_actions (id, target_operation_id, disposition, actor_id, reason, replay_operation_id)
      VALUES (${randomUUID()}, ${deadLetter}, 'replayed', 'operator', 'test replay', ${replay})
    `

    const deleted = await operations().pruneSucceededOperations([{ kind: 'clan-refresh', keepDays: 7 }], 100)

    expect(deleted.size).toBe(0)
    expect(await remainingIds([replay])).toEqual([replay])
  })

  test('finds candidates through the succeeded index in a generic plan', async () => {
    await database.sql`
      INSERT INTO queue.operations
        (id, effect_operation_id, kind, dedupe_key, operation_key, payload, provenance, status, max_attempts,
         completed_at)
      SELECT id, id, ${planFixtureKind}, id::text, id::text, '{}', '{}', 'succeeded', 1, now()
      FROM (SELECT gen_random_uuid() AS id FROM generate_series(1, 10000)) AS finished
    `

    await database.sql`ANALYZE queue.operations`

    const [statement] = await captureStatements(database.connectionString, (capturing) =>
      createPostgresRefreshOperations({ database: capturing }, { operationKinds: [] }).pruneSucceededOperations(
        [{ kind: planFixtureKind, keepDays: 7 }],
        2_000,
      ),
    )

    const nodes = await genericPlanNodes(database.sql, statement)

    // only the candidate search: on a table this small the reference checks hash the whole table, which at production
    // size gives way to probes of their indexes
    const candidateScans = nodes.filter(
      (node) => node['Relation Name'] === 'operations' && node.Alias?.startsWith('operation'),
    )

    expect(candidateScans.filter((node) => node['Node Type'].includes('Seq Scan'))).toEqual([])
    expect(nodes.some((node) => node['Index Name'] === 'refresh_operations_succeeded_by_kind')).toBe(true)
  })

  test('reads nothing when no kind has a window', async () => {
    const old = await seedOperation({ kind: 'player-discovery-projection', completedDaysAgo: 400 })

    expect((await operations().pruneSucceededOperations([], 100)).size).toBe(0)
    expect(await remainingIds([old])).toEqual([old])
  })
})

import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'bun:test'
import type { TestDatabase } from '@brawltome/foundation/testing'
import { captureStatements, createTestDatabase, genericPlanNodes } from '@brawltome/foundation/testing'
import { createRefreshEffectPruner } from '../index'
import { playerTestModules } from './test-modules'

const lowestId = '00000000-0000-0000-0000-000000000000'

let database: TestDatabase

// ids in a known order, since the pruner goes through them from low to high
const operationId = (number: number) => `00000000-0000-0000-0000-${String(number).padStart(12, '0')}`

type OperationSeed = { status: 'succeeded' | 'dead_letter' | 'pending'; replayOf?: string }

async function insertOperation(id: string, { status, replayOf }: OperationSeed) {
  const isFinished = status !== 'pending'

  await database.sql`
    INSERT INTO queue.operations
      (id, effect_operation_id, replayed_from_operation_id, kind, dedupe_key, operation_key, payload, provenance,
       status, max_attempts, completed_at)
    VALUES (${id}, ${replayOf ?? id}, ${replayOf ?? null}, 'interactive-player-refresh', ${id}, ${id}, '{}', '{}',
            ${status}, 1, ${isFinished ? '2026-01-01T00:00:00.000Z' : null})
  `
}

async function insertEffects(...ids: string[]) {
  await database.sql`
    INSERT INTO players.interactive_refresh_effects (operation_id, section, lease_token)
    SELECT id, section, 1 FROM unnest(${ids}::uuid[]) id, unnest(ARRAY['ranked', 'stats']) section
  `
}

async function keptOperationIds(): Promise<string[]> {
  const rows = await database.sql<Array<{ operation_id: string }>>`
    SELECT DISTINCT operation_id FROM players.interactive_refresh_effects ORDER BY operation_id
  `

  return rows.map((row) => row.operation_id)
}

beforeAll(async () => {
  database = await createTestDatabase({ label: 'player_effect_pruner', modules: playerTestModules })
})

beforeEach(async () => {
  await database.sql`DELETE FROM queue.operations`
  await database.sql`DELETE FROM players.interactive_refresh_effects`
})

afterAll(async () => {
  await database?.drop()
})

describe('refresh effect pruner', () => {
  test('deletes the effects of refreshes the queue has pruned, both sections', async () => {
    await insertOperation(operationId(2), { status: 'succeeded' })
    await insertEffects(operationId(1), operationId(2))

    const pruner = createRefreshEffectPruner(database, { startAfter: lowestId })

    expect(await pruner.tick()).toBe(2)
    expect(await keptOperationIds()).toEqual([operationId(2)])
  })

  test('keeps the effects of a refresh that can still run, be replayed or is being replayed', async () => {
    const [pending, deadLetter, replayed, replay] = [1, 2, 3, 4].map(operationId)

    await insertOperation(pending, { status: 'pending' })
    await insertOperation(deadLetter, { status: 'dead_letter' })
    await insertOperation(replayed, { status: 'dead_letter' })
    await insertOperation(replay, { status: 'pending', replayOf: replayed })
    await insertEffects(pending, deadLetter, replayed)

    expect(await createRefreshEffectPruner(database, { startAfter: lowestId }).tick()).toBe(0)
    expect(await keptOperationIds()).toEqual([pending, deadLetter, replayed])
  })

  test('takes one batch a minute and comes back to the refreshes before its start', async () => {
    let nowMs = 0

    await insertEffects(...[1, 2, 3, 4, 5].map(operationId))

    const pruner = createRefreshEffectPruner(database, { batchSize: 2, startAfter: operationId(2), now: () => nowMs })

    expect(await pruner.tick()).toBe(4)
    expect(await keptOperationIds()).toEqual([1, 2, 5].map(operationId))

    nowMs = 59_999
    expect(await pruner.tick()).toBe(0)

    nowMs = 60_000
    expect(await pruner.tick()).toBe(2)

    nowMs = 120_000
    expect(await pruner.tick()).toBe(4)
    expect(await keptOperationIds()).toEqual([])
  })

  test('reads and deletes through the primary keys in a generic plan', async () => {
    await database.sql`
      INSERT INTO players.interactive_refresh_effects (operation_id, section, lease_token)
      SELECT gen_random_uuid(), 'ranked', 1 FROM generate_series(1, 10000)
    `

    await database.sql`
      INSERT INTO queue.operations
        (id, effect_operation_id, kind, dedupe_key, operation_key, payload, provenance, status, max_attempts,
         completed_at)
      SELECT id, id, 'interactive-player-refresh', id::text, id::text, '{}', '{}', 'succeeded', 1, now()
      FROM (SELECT gen_random_uuid() AS id FROM generate_series(1, 10000)) AS finished
    `

    await database.sql`ANALYZE players.interactive_refresh_effects, queue.operations`

    const statements = await captureStatements(database.connectionString, (capturing) =>
      createRefreshEffectPruner(capturing, { startAfter: lowestId, batchSize: 100 }).tick(),
    )

    expect(statements).toHaveLength(3)

    const plans = await Promise.all(statements.map((statement) => genericPlanNodes(database.sql, statement)))

    expect(plans.flat().filter((node) => node['Node Type'].includes('Seq Scan'))).toEqual([])
  })
})

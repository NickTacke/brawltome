import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { randomUUID } from 'node:crypto'
import type { TestDatabase } from '@brawltome/foundation/testing'
import { createTestDatabase } from '@brawltome/foundation/testing'
import { createPostgresRefreshOperations, reconcileFixedSchedule } from '@brawltome/queue'
import { createPassthroughJobContract } from '@brawltome/queue/testing'
import { migrationModules } from '../src/modules'

let database: TestDatabase

beforeAll(async () => {
  database = await createTestDatabase({ label: 'operation_deletes', modules: migrationModules })
}, 60_000)

afterAll(async () => {
  await database?.drop()
})

const leaderboardContract = createPassthroughJobContract('leaderboard-1v1')

async function materializeLeaderboardOperation(): Promise<string> {
  const intervalMs = 60_000
  const operationKeyPrefix = `delete:${randomUUID()}`

  await reconcileFixedSchedule(database, {
    job: leaderboardContract,
    schedule: {
      scheduleKey: `delete:${randomUUID()}`,
      operationKeyPrefix,
      kind: 'leaderboard-1v1',
      workClass: 'leaderboard',
      intervalMs,
      firstDueAt: new Date(Date.now() - 1_000).toISOString(),
      payload: { pageDepth: 1, intervalMs },
      provenance: { source: 'integration-test', requestedBy: 'operation-deletes' },
    },
  })

  const operations = createPostgresRefreshOperations(
    { database },
    { operationKinds: [], jobs: [leaderboardContract], readAppliedLeaderboardEffects: async () => new Set() },
  )

  await operations.materializeDueSchedules()

  const [operation] = await database.sql<Array<{ id: string }>>`
    SELECT id FROM queue.operations WHERE operation_key LIKE ${`${operationKeyPrefix}%`}
  `

  if (!operation) {
    throw new Error(`materialize a leaderboard operation for ${operationKeyPrefix}: none was created`)
  }

  return operation.id
}

describe('deleting an operation', () => {
  test('deletes its schedule occurrences and leaderboard effect', async () => {
    const operationId = await materializeLeaderboardOperation()

    await database.sql`
      INSERT INTO rankings.leaderboard_effects (operation_key, operation_id, operation_kind, lease_token)
      VALUES (${`effect:${operationId}`}, ${operationId}, 'leaderboard-1v1', 1)
    `

    // a later window that found this operation still running points at it instead of making its own
    await database.sql`
      INSERT INTO queue.schedule_occurrences
        (id, schedule_id, deduplicated_to_operation_id, disposition, first_window_number, last_window_number,
         window_due_at, materialized_at, lateness_ms, missed_window_count, catch_up)
      SELECT gen_random_uuid(), schedule_id, operation_id, 'deduplicated', last_window_number + 1,
             last_window_number + 1, window_due_at + interval '1 minute', materialized_at, 0, 0, false
      FROM queue.schedule_occurrences
      WHERE operation_id = ${operationId}
    `

    await database.sql`DELETE FROM queue.operations WHERE id = ${operationId}`

    const [remaining] = await database.sql<Array<{ occurrences: number; effects: number }>>`
      SELECT
        (
          SELECT count(*)::int FROM queue.schedule_occurrences
          WHERE operation_id = ${operationId} OR deduplicated_to_operation_id = ${operationId}
        ) AS occurrences,
        (SELECT count(*)::int FROM rankings.leaderboard_effects WHERE operation_id = ${operationId}) AS effects
    `

    expect(remaining).toEqual({ occurrences: 0, effects: 0 })
  })
})

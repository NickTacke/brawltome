import type { Database } from '@brawltome/foundation'
import type { SucceededRetention } from '../domain/succeeded-retention'

// deletes up to limit succeeded operations older than their kind's window, oldest first, and counts them per kind.
// attempts, effects and schedule occurrences go with them by cascade. an operation another row still points at stays:
// a replay's original, and the target or replay of a dead letter action
export async function pruneSucceededOperations(
  database: Database,
  input: { retention: readonly SucceededRetention[]; limit: number },
): Promise<ReadonlyMap<string, number>> {
  if (input.retention.length === 0) {
    return new Map()
  }

  const retention = JSON.stringify(input.retention.map(({ kind, keepDays }) => ({ kind, keep_days: keepDays })))

  const deleted = await database.sql<Array<{ kind: string; count: number }>>`
    WITH retention AS (
      SELECT * FROM jsonb_to_recordset(${retention}::text::jsonb) AS retention(kind text, keep_days int)
    ), expired AS (
      SELECT candidate.id
      FROM retention
      CROSS JOIN LATERAL (
        SELECT operation.id, operation.completed_at
        FROM queue.operations operation
        WHERE operation.kind = retention.kind
          AND operation.status = 'succeeded'
          AND operation.completed_at < now() - make_interval(days => retention.keep_days)
          AND NOT EXISTS (
            SELECT 1 FROM queue.operations other
            WHERE other.effect_operation_id = operation.id AND other.id <> operation.id
          )
          AND NOT EXISTS (
            SELECT 1 FROM queue.operations other WHERE other.replayed_from_operation_id = operation.id
          )
          AND NOT EXISTS (
            SELECT 1 FROM queue.dead_letter_actions action WHERE action.target_operation_id = operation.id
          )
          AND NOT EXISTS (
            SELECT 1 FROM queue.dead_letter_actions action WHERE action.replay_operation_id = operation.id
          )
        ORDER BY operation.completed_at
        LIMIT ${input.limit}
      ) candidate
      ORDER BY candidate.completed_at
      LIMIT ${input.limit}
    ), removed AS (
      DELETE FROM queue.operations operation
      USING expired
      WHERE operation.id = expired.id
      RETURNING operation.kind
    )
    SELECT kind, count(*)::int AS count FROM removed GROUP BY kind
  `

  return new Map(deleted.map(({ kind, count }) => [kind, count]))
}

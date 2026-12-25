import type { Database } from '@brawltome/foundation'
import { findPrunedOperations } from '@brawltome/queue'

export type RefreshEffectBatch = { deleted: number; lastOperationId: string | null }

// goes over the next refreshes after an operation id and deletes the effects of those the queue has pruned. an effect
// keeps a repeated or replayed refresh from storing its result twice, so it stays as long as its operation does.
// lastOperationId is null once there is nothing left after this batch
export async function pruneRefreshEffects(
  database: Database,
  batch: { afterOperationId: string; limit: number },
): Promise<RefreshEffectBatch> {
  const rows = await database.sql<Array<{ operation_id: string }>>`
    SELECT DISTINCT operation_id
    FROM players.interactive_refresh_effects
    WHERE operation_id > ${batch.afterOperationId}::uuid
    ORDER BY operation_id
    LIMIT ${batch.limit}
  `

  const operationIds = rows.map((row) => row.operation_id)
  const lastOperationId = operationIds.length < batch.limit ? null : (operationIds.at(-1) ?? null)
  const prunedIds = await findPrunedOperations(database, operationIds)

  if (prunedIds.length === 0) {
    return { deleted: 0, lastOperationId }
  }

  const { count } = await database.sql`
    DELETE FROM players.interactive_refresh_effects WHERE operation_id = ANY(${prunedIds}::uuid[])
  `

  return { deleted: count, lastOperationId }
}

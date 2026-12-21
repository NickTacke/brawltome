import type { Queryable } from '@brawltome/foundation'
import type { ProjectionOwner, ReconciliationDifference, ReconciliationResult } from '../domain/model'

export async function existingReconciliation(
  sql: Queryable,
  operationId: string,
): Promise<ReconciliationResult | null> {
  const [run] = await sql<
    Array<{
      run_id: string
      entity_kind: ProjectionOwner
      observed_source_version: string | number
      pending_event_count: number
      oldest_pending_at: Date | null
      expected_hash: string
      projected_hash_before: string
      projected_hash_after: string
      exact_before: boolean
      exact_after: boolean
      repaired: boolean
      difference_count: number
      difference_details_truncated: boolean
    }>
  >`
    SELECT run_id, entity_kind, observed_source_version, pending_event_count, oldest_pending_at,
           expected_hash, projected_hash_before, projected_hash_after,
           exact_before, exact_after, repaired, difference_count, difference_details_truncated
    FROM discovery.reconciliation_runs WHERE operation_id = ${operationId}::uuid
  `

  if (!run) {
    return null
  }

  const differences = await sql<Array<{ entity_id: number; difference_kind: ReconciliationDifference['kind'] }>>`
    SELECT entity_id, difference_kind FROM discovery.reconciliation_differences
    WHERE run_id = ${run.run_id} ORDER BY entity_id
  `

  return {
    runId: run.run_id,
    owner: run.entity_kind,
    observedSourceVersion: Number(run.observed_source_version),
    pendingEventCount: run.pending_event_count,
    oldestPendingAt: run.oldest_pending_at,
    expectedHash: run.expected_hash,
    projectedHashBefore: run.projected_hash_before,
    projectedHashAfter: run.projected_hash_after,
    exactBefore: run.exact_before,
    exactAfter: run.exact_after,
    repaired: run.repaired,
    differenceCount: run.difference_count,
    differenceDetailsTruncated: run.difference_details_truncated,
    differences: differences.map((difference) => ({
      entityId: difference.entity_id,
      kind: difference.difference_kind,
    })),
  }
}

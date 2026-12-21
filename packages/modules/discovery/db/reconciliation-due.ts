import type { Sql } from '@brawltome/foundation'
import type { ProjectionOwner } from '../domain/model'

export async function reconciliationDue(client: Sql, owner: ProjectionOwner, intervalMs: number): Promise<boolean> {
  if (!Number.isSafeInteger(intervalMs) || intervalMs < 1) {
    throw new Error('Discovery reconciliation interval must be a positive safe integer')
  }

  const [result] = await client<Array<{ due: boolean }>>`
    SELECT NOT EXISTS (
      SELECT 1 FROM discovery.reconciliation_runs
      WHERE entity_kind = ${owner}
        AND completed_at > clock_timestamp() - (${intervalMs} * interval '1 millisecond')
    ) AS due
  `

  return result.due
}

import type { Sql } from '@brawltome/foundation'
import type { ProjectionOwner } from '../domain/model'

export async function projectionEffectState(client: Sql, owner: ProjectionOwner, operationId: string) {
  const [effect] = await client<Array<{ acknowledged_at: Date | null }>>`
    SELECT acknowledged_at
    FROM discovery.projection_effects
    WHERE operation_id = ${operationId}::uuid AND entity_kind = ${owner}
  `

  if (!effect) {
    return 'none' as const
  }

  return effect.acknowledged_at ? ('acknowledged' as const) : ('applied' as const)
}

export async function reconciliationEffectApplied(client: Sql, operationId: string): Promise<boolean> {
  const [result] = await client<Array<{ applied: boolean }>>`
    SELECT EXISTS (
      SELECT 1 FROM discovery.reconciliation_runs WHERE operation_id = ${operationId}::uuid
    ) AS applied
  `

  return result.applied
}

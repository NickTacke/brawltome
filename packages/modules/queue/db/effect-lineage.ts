import type { Queryable } from '@brawltome/foundation'

export type EffectLineage = {
  hasUnfinished: boolean
  hasFinished: boolean
  lastFinishedAt: Date | null
}

type LineageRow = {
  effect_operation_id: string
  has_unfinished: boolean
  has_finished: boolean
  last_finished_at: Date | null
}

// what the operations sharing an effect (the original and any replays) add up to; an effect with none is absent
export async function readEffectLineage(
  sql: Queryable,
  effectOperationIds: readonly string[],
): Promise<Map<string, EffectLineage>> {
  if (effectOperationIds.length === 0) {
    return new Map()
  }

  const rows = await sql<LineageRow[]>`
    SELECT effect_operation_id,
           bool_or(status NOT IN ('succeeded', 'dead_letter')) AS has_unfinished,
           bool_or(status IN ('succeeded', 'dead_letter')) AS has_finished,
           max(completed_at) FILTER (WHERE status IN ('succeeded', 'dead_letter')) AS last_finished_at
    FROM queue.operations
    WHERE effect_operation_id = ANY(${[...effectOperationIds]}::uuid[])
    GROUP BY effect_operation_id
  `

  return new Map(
    rows.map((row) => [
      row.effect_operation_id,
      {
        hasUnfinished: row.has_unfinished,
        hasFinished: row.has_finished,
        lastFinishedAt: row.last_finished_at,
      },
    ]),
  )
}

export type OperationIdentity = {
  operationId: string
  effectOperationId: string
  operationKey: string
  kind: string
}

export async function operationMatches(sql: Queryable, identity: OperationIdentity): Promise<boolean> {
  const [operation] = await sql<Array<{ matches: boolean }>>`
    SELECT effect_operation_id = ${identity.effectOperationId}
       AND operation_key = ${identity.operationKey}
       AND kind = ${identity.kind} AS matches
    FROM queue.operations WHERE id = ${identity.operationId}
  `

  return operation?.matches === true
}

import { parseBoundedInteger } from '@brawltome/foundation'
import type { SucceededRetention } from '@brawltome/queue'
import type { Telemetry } from '@brawltome/telemetry'
import type { Planner } from './planners'

const batchIntervalMs = 60_000

// one batch of 2,000 takes about half a second on a production-sized copy, attempts and effects included
export function readOperationRetentionRowsPerMinute(value: string | undefined): number {
  return parseBoundedInteger(value, {
    name: 'OPERATION_RETENTION_ROWS_PER_MINUTE',
    fallback: 2_000,
    minimum: 1,
    maximum: 20_000,
  })
}

export type OperationRetentionDependencies = {
  retention: readonly SucceededRetention[]
  rowsPerMinute: number
  prune(retention: readonly SucceededRetention[], limit: number): Promise<ReadonlyMap<string, number>>
  metrics: Pick<Telemetry['metrics'], 'add'>
  now?: () => number
}

// one batch a minute at most, so the first pass over months of finished jobs spreads its deletes and WAL over hours
export function createOperationRetentionPlanner(dependencies: OperationRetentionDependencies): Planner {
  const now = dependencies.now ?? Date.now
  let lastBatchAt: number | null = null

  return {
    name: 'operation-retention',
    async tick() {
      if (dependencies.retention.length === 0) {
        return 0
      }

      const startedAt = now()

      if (lastBatchAt !== null && startedAt - lastBatchAt < batchIntervalMs) {
        return 0
      }

      lastBatchAt = startedAt

      const deleted = await dependencies.prune(dependencies.retention, dependencies.rowsPerMinute)
      let total = 0

      for (const [kind, count] of deleted) {
        dependencies.metrics.add('operations_pruned_total', count, { kind })
        total += count
      }

      return total
    },
  }
}

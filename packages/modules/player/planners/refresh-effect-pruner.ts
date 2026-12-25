import { randomUUID } from 'node:crypto'
import type { Database } from '@brawltome/foundation'
import { pruneRefreshEffects } from '../db/refresh-effects/prune-refresh-effects'

const batchIntervalMs = 60_000

const lowestOperationId = '00000000-0000-0000-0000-000000000000'

type RefreshEffectPrunerOptions = { batchSize?: number; startAfter?: string; now?: () => number }

// goes round the table by operation id, one batch a minute, so 700,000 rows take under six hours. the round starts at
// a random id, or a worker that restarts often would only ever clean the lowest ids
export function createRefreshEffectPruner(database: Database, options: RefreshEffectPrunerOptions = {}) {
  const { batchSize = 2_000, startAfter = randomUUID(), now = Date.now } = options
  let afterOperationId = startAfter
  let lastBatchAtMs: number | null = null

  return {
    async tick(): Promise<number> {
      const startedAtMs = now()

      if (lastBatchAtMs !== null && startedAtMs - lastBatchAtMs < batchIntervalMs) {
        return 0
      }

      lastBatchAtMs = startedAtMs

      const { deleted, lastOperationId } = await pruneRefreshEffects(database, { afterOperationId, limit: batchSize })

      afterOperationId = lastOperationId ?? lowestOperationId

      return deleted
    },
  }
}

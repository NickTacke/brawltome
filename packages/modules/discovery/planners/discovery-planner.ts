import type { DiscoveryConfig } from '../config'
import { createDiscoveryReconciliationBackoff } from '../jobs/discovery-reconciliation-backoff'
import type { DiscoveryEnqueueDependencies } from './enqueue-discovery-jobs'
import { enqueueDiscoveryJobs } from './enqueue-discovery-jobs'

export type DiscoveryPlannerDependencies = Pick<DiscoveryEnqueueDependencies, 'sources' | 'checks'> & {
  config: DiscoveryConfig
  operations: DiscoveryEnqueueDependencies['operations'] & {
    operationStatus(operationId: string): Promise<string | null>
  }
  now?: () => number
}

export function createDiscoveryPlanner({ config, operations, sources, checks, now }: DiscoveryPlannerDependencies) {
  // lives as long as the planner, so a cooldown carries over from one tick to the next
  const reconciliationBackoff = createDiscoveryReconciliationBackoff({
    baseMs: config.reconciliationFailureBackoffMs,
    maxMs: config.reconciliationMaxFailureBackoffMs,
    operationStatus: (operationId) => operations.operationStatus(operationId),
    now,
  })

  return {
    tick: () => enqueueDiscoveryJobs({ config, operations, sources, checks, reconciliationBackoff }),
  }
}

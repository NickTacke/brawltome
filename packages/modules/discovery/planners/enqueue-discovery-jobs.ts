import { randomUUID } from 'node:crypto'
import type { AcceptOperationInput, AcceptOperationResult } from '@brawltome/queue'
import type { DiscoveryConfig } from '../config'
import type { PostgresDiscovery } from '../db/postgres-discovery'
import type { ProjectionOwner } from '../domain/model'
import type { DiscoveryReconciliationBackoff } from '../jobs/discovery-reconciliation-backoff'
import { discoveryReconciliationContract } from '../jobs/discovery-reconciliation-contract'
import { clanDiscoveryProjectionContract, playerDiscoveryProjectionContract } from '../jobs/projection-contract'

export type DiscoveryEnqueueDependencies = {
  config: Pick<DiscoveryConfig, 'projectionBatchSize' | 'reconciliationIntervalMs'>
  operations: { accept(input: AcceptOperationInput<unknown>): Promise<AcceptOperationResult> }
  sources: Record<ProjectionOwner, { lag(): Promise<number> }>
  checks: Pick<PostgresDiscovery, 'reconciliationDue'>
  reconciliationBackoff: Pick<DiscoveryReconciliationBackoff, 'shouldEnqueue' | 'recordEnqueued'>
}

const discoveryDefinitions = [
  { owner: 'player', projection: playerDiscoveryProjectionContract },
  { owner: 'clan', projection: clanDiscoveryProjectionContract },
] as const

async function enqueueProjection(
  { config, operations, sources }: DiscoveryEnqueueDependencies,
  owner: ProjectionOwner,
  job: typeof playerDiscoveryProjectionContract,
): Promise<number> {
  if ((await sources[owner].lag()) <= 0) {
    return 0
  }

  const projection = await operations.accept({
    job,
    dedupeKey: `discovery:${owner}:pending`,
    operationKey: `discovery:${owner}:${randomUUID()}`,
    workClass: 'projection',
    payload: { batchSize: config.projectionBatchSize },
    provenance: { source: 'projection-delivery', requestedBy: 'issue-200' },
  })

  return projection.outcome === 'accepted' ? 1 : 0
}

async function enqueueReconciliation(
  { config, operations, checks, reconciliationBackoff }: DiscoveryEnqueueDependencies,
  owner: ProjectionOwner,
): Promise<number> {
  const isDue = await checks.reconciliationDue(owner, config.reconciliationIntervalMs)

  if (!isDue || !(await reconciliationBackoff.shouldEnqueue(owner))) {
    return 0
  }

  const reconciliation = await operations.accept({
    job: discoveryReconciliationContract,
    dedupeKey: `discovery:${owner}:reconciliation`,
    operationKey: `discovery:${owner}:reconciliation:${randomUUID()}`,
    workClass: 'projection',
    payload: { owner },
    provenance: { source: 'owner-fact-reconciliation', requestedBy: 'issue-200' },
  })

  reconciliationBackoff.recordEnqueued(owner, reconciliation.operationId)

  return reconciliation.outcome === 'accepted' ? 1 : 0
}

export async function enqueueDiscoveryJobs(dependencies: DiscoveryEnqueueDependencies): Promise<number> {
  let enqueued = 0

  for (const { owner, projection } of discoveryDefinitions) {
    enqueued += await enqueueProjection(dependencies, owner, projection)
    enqueued += await enqueueReconciliation(dependencies, owner)
  }

  return enqueued
}

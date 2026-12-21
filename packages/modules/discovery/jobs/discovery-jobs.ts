import type { JobContract, JobDefinition, Lease } from '@brawltome/queue'
import type { PostgresDiscovery } from '../db/postgres-discovery'
import type { ClanProjectionSource, PlayerProjectionSource } from '../domain/model'
import { createClanDiscoveryProjectionJob } from './clan-discovery-projection-job'
import { discoveryReconciliationContract } from './discovery-reconciliation-contract'
import { createDiscoveryReconciliationJob } from './discovery-reconciliation-job'
import { createPlayerDiscoveryProjectionJob } from './player-discovery-projection-job'
import { clanDiscoveryProjectionContract, playerDiscoveryProjectionContract } from './projection-contract'

export type DiscoveryJobDependencies = {
  // projection and reconciliation work, on the discovery client
  work: Pick<PostgresDiscovery, 'deliverPendingPlayers' | 'deliverPendingClans' | 'reconcilePlayers' | 'reconcileClans'>
  // the quick checks claim makes, on the main client so they never queue behind a reconciliation
  checks: Pick<PostgresDiscovery, 'projectionEffectState' | 'reconciliationEffectApplied'>
  playerSource: PlayerProjectionSource
  clanSource: ClanProjectionSource
  leaseActive: (lease: Lease<unknown>) => Promise<boolean>
}

export const discoveryJobContracts: ReadonlyArray<JobContract<unknown>> = [
  playerDiscoveryProjectionContract,
  clanDiscoveryProjectionContract,
  discoveryReconciliationContract,
]

export function createDiscoveryJobs(dependencies: DiscoveryJobDependencies): Array<JobDefinition<unknown>> {
  const { work, checks, playerSource, clanSource, leaseActive } = dependencies

  const playerProjection = createPlayerDiscoveryProjectionJob({
    deliverPending: (batchSize, effectOperationId, isLeaseActive) =>
      work.deliverPendingPlayers(playerSource, batchSize, effectOperationId, isLeaseActive),
    projectionEffectState: (effectOperationId) => checks.projectionEffectState('player', effectOperationId),
    leaseActive,
  })

  const clanProjection = createClanDiscoveryProjectionJob({
    deliverPending: (batchSize, effectOperationId, isLeaseActive) =>
      work.deliverPendingClans(clanSource, batchSize, effectOperationId, isLeaseActive),
    projectionEffectState: (effectOperationId) => checks.projectionEffectState('clan', effectOperationId),
    leaseActive,
  })

  const reconciliation = createDiscoveryReconciliationJob({
    reconcile: (owner, effectOperationId, isLeaseActive) =>
      owner === 'player'
        ? work.reconcilePlayers(playerSource, effectOperationId, isLeaseActive)
        : work.reconcileClans(clanSource, effectOperationId, isLeaseActive),
    reconciliationEffectApplied: (effectOperationId) => checks.reconciliationEffectApplied(effectOperationId),
    leaseActive,
  })

  return [playerProjection, clanProjection, reconciliation]
}

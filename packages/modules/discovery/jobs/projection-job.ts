import type { EffectState, FailureDecision, JobContract, JobDefinition, Lease } from '@brawltome/queue'
import { defineJob, isSourceFailure } from '@brawltome/queue'
import { discoveryClaimLockKey } from './claim-lock-key'
import type { ProjectionPayload } from './projection-contract'

export type { ProjectionPayload }

export type ProjectionJobDependencies = {
  deliverPending: (
    batchSize: number,
    effectOperationId: string,
    isLeaseActive: () => Promise<boolean>,
  ) => Promise<unknown>
  projectionEffectState: (effectOperationId: string) => Promise<EffectState>
  leaseActive: (lease: Lease<unknown>) => Promise<boolean>
}

const acknowledgmentPending: FailureDecision = {
  action: 'retry-applied-effect',
  failure: {
    code: 'discovery_projection_acknowledgment_pending',
    message: 'Discovery projection applied; owner acknowledgment remains pending',
  },
}

async function decideAppliedEffectFailure(
  lease: Lease<ProjectionPayload>,
  projectionEffectState: ProjectionJobDependencies['projectionEffectState'],
): Promise<FailureDecision | null> {
  let effectState: EffectState

  try {
    effectState = await projectionEffectState(lease.effectOperationId)
  } catch {
    return acknowledgmentPending
  }

  if (effectState === 'acknowledged') {
    return { action: 'complete' }
  }

  if (effectState === 'applied') {
    return acknowledgmentPending
  }

  return null
}

// an effect that landed before a failure must not be dead-lettered or retried from scratch
export function createProjectionJob(
  identity: { contract: JobContract<ProjectionPayload>; failureCode: string },
  dependencies: ProjectionJobDependencies,
): JobDefinition<ProjectionPayload> {
  const { deliverPending, projectionEffectState, leaseActive } = dependencies

  return defineJob<ProjectionPayload>({
    ...identity.contract,
    failureCode: identity.failureCode,
    claimLockKey: discoveryClaimLockKey,
    effectState: (_transaction, lease) => projectionEffectState(lease.effectOperationId),
    async run(lease, tools) {
      await deliverPending(lease.payload.batchSize, lease.effectOperationId, () => leaseActive(lease))

      const transition = await tools.queue.complete(lease)

      return transition === 'lease-lost' ? 'lease_lost' : 'succeeded'
    },
    async decideFailure(error, lease) {
      // a source outage on a projection whose effect landed must still wait for the source
      if (isSourceFailure(error)) {
        return null
      }

      return decideAppliedEffectFailure(lease, projectionEffectState)
    },
  })
}

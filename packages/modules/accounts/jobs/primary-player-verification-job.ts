import type { AttemptOutcome, JobDefinition, JobTools, Lease } from '@brawltome/queue'
import { defineJob } from '@brawltome/queue'
import type { ProofEffectCommitResult } from '../db/proof-effects'
import { proofEffectState } from '../db/proof-effects'
import type { Accounts } from '../domain/accounts'
import type { ProofEffectPayload } from './primary-player-verification-contract'
import { primaryPlayerVerificationContract } from './primary-player-verification-contract'

type PrimaryPlayerEvidenceResolver = Parameters<Accounts['resolvePrimaryPlayerVerification']>[1]

export type ProofEffects = {
  // writes the effect only while the lease is held
  commit(lease: Lease<ProofEffectPayload>): Promise<ProofEffectCommitResult>
}

export type PrimaryPlayerVerificationJobDependencies = {
  accounts: Pick<Accounts, 'resolvePrimaryPlayerVerification'>
  // the Steam resolver, with every Brawlhalla call admitted under this lease
  createEvidenceResolver: (lease: Lease<ProofEffectPayload>) => PrimaryPlayerEvidenceResolver
  proofEffects: ProofEffects
}

async function completeWithProofEffect(
  lease: Lease<ProofEffectPayload>,
  tools: Pick<JobTools, 'queue'>,
  proofEffects: ProofEffects,
): Promise<AttemptOutcome> {
  const effect = await proofEffects.commit(lease)

  if (effect === 'lease-lost') {
    return 'lease_lost'
  }

  if (effect === 'effect-conflict') {
    const transition = await tools.queue.fail(
      lease,
      { code: 'effect_conflict', message: 'Operation key belongs to a different effect', retryable: false },
      0,
    )

    return transition === 'lease-lost' ? 'lease_lost' : 'dead_letter'
  }

  const transition = await tools.queue.complete(lease)

  return transition === 'lease-lost' ? 'lease_lost' : 'succeeded'
}

export function createPrimaryPlayerVerificationJob(
  dependencies: PrimaryPlayerVerificationJobDependencies,
): JobDefinition<ProofEffectPayload> {
  const { accounts, createEvidenceResolver, proofEffects } = dependencies

  return defineJob<ProofEffectPayload>({
    ...primaryPlayerVerificationContract,
    // the code this work reported as a proof, so dashboards read the same before and after
    failureCode: 'proof_execution_failed',
    effectState: proofEffectState,
    async run(lease, tools) {
      await accounts.resolvePrimaryPlayerVerification(lease.payload.value, createEvidenceResolver(lease))

      return completeWithProofEffect(lease, tools, proofEffects)
    },
  })
}

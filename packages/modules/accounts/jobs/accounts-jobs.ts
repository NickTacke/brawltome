import type { JobContract, JobDefinition, ProofEffectPayload } from '@brawltome/queue'
import { completeWithProofEffect, defineJob, proofContract } from '@brawltome/queue'
import { proofEffectState } from '../db/proof-effects'
import { primaryPlayerVerificationContract } from './primary-player-verification-contract'
import type { PrimaryPlayerVerificationJobDependencies } from './primary-player-verification-job'
import { createPrimaryPlayerVerificationJob } from './primary-player-verification-job'

export type AccountsJobDependencies = PrimaryPlayerVerificationJobDependencies

// a proof row with a primary-player key is a verification written before the kind existed, or a replay of one
function createProofJob(verificationJob: JobDefinition<ProofEffectPayload>): JobDefinition<ProofEffectPayload> {
  return defineJob<ProofEffectPayload>({
    ...proofContract,
    failureCode: 'proof_execution_failed',
    effectState: proofEffectState,
    run(lease, tools) {
      if (lease.operationKey.startsWith('primary-player:')) {
        return verificationJob.run(lease, tools)
      }

      return completeWithProofEffect(lease, tools)
    },
  })
}

export const accountsJobContracts: ReadonlyArray<JobContract<unknown>> = [
  primaryPlayerVerificationContract,
  proofContract,
]

export function createAccountsJobs(dependencies: AccountsJobDependencies): Array<JobDefinition<unknown>> {
  const verificationJob = createPrimaryPlayerVerificationJob(dependencies)
  const proofJob = createProofJob(verificationJob)

  return [verificationJob, proofJob]
}

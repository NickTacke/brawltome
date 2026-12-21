import type { JobContract, JobDefinition } from '@brawltome/queue'
import { primaryPlayerVerificationContract } from './primary-player-verification-contract'
import type { PrimaryPlayerVerificationJobDependencies } from './primary-player-verification-job'
import { createPrimaryPlayerVerificationJob } from './primary-player-verification-job'

export type AccountsJobDependencies = PrimaryPlayerVerificationJobDependencies

export const accountsJobContracts: ReadonlyArray<JobContract<unknown>> = [primaryPlayerVerificationContract]

export function createAccountsJobs(dependencies: AccountsJobDependencies): Array<JobDefinition<unknown>> {
  return [createPrimaryPlayerVerificationJob(dependencies)]
}

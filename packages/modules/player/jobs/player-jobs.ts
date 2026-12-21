import type { JobContract, JobDefinition } from '@brawltome/queue'
import { interactivePlayerRefreshContract } from './interactive-player-refresh-contract'
import type { InteractivePlayerRefreshJobDependencies } from './interactive-player-refresh-job'
import { createInteractivePlayerRefreshJob } from './interactive-player-refresh-job'
import { playerNameVerificationContract } from './player-name-verification-contract'
import type { PlayerNameVerificationJobDependencies } from './player-name-verification-job'
import { createPlayerNameVerificationJob } from './player-name-verification-job'

export type PlayerJobDependencies = InteractivePlayerRefreshJobDependencies & PlayerNameVerificationJobDependencies

export const playerJobContracts: ReadonlyArray<JobContract<unknown>> = [
  interactivePlayerRefreshContract,
  playerNameVerificationContract,
]

export function createPlayerJobs(dependencies: PlayerJobDependencies): Array<JobDefinition<unknown>> {
  const refreshJob = createInteractivePlayerRefreshJob(dependencies)
  const nameVerificationJob = createPlayerNameVerificationJob(dependencies)

  return [refreshJob, nameVerificationJob]
}

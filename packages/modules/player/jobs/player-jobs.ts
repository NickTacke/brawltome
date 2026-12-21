import type { JobContract, JobDefinition } from '@brawltome/queue'
import { interactivePlayerRefreshContract } from './interactive-player-refresh-contract'
import type { InteractivePlayerRefreshJobDependencies } from './interactive-player-refresh-job'
import { createInteractivePlayerRefreshJob } from './interactive-player-refresh-job'
import { playerNameVerificationContract } from './player-name-verification-contract'
import type { PlayerNameVerificationJobDependencies } from './player-name-verification-job'
import { createPlayerNameVerificationJob } from './player-name-verification-job'
import { rankedPlayerPulseContract } from './ranked-player-pulse-contract'
import type { RankedPlayerPulseJobDependencies } from './ranked-player-pulse-job'
import { createRankedPlayerPulseJob } from './ranked-player-pulse-job'

export type PlayerJobDependencies = InteractivePlayerRefreshJobDependencies &
  RankedPlayerPulseJobDependencies &
  PlayerNameVerificationJobDependencies

export const playerJobContracts: ReadonlyArray<JobContract<unknown>> = [
  interactivePlayerRefreshContract,
  rankedPlayerPulseContract,
  playerNameVerificationContract,
]

export function createPlayerJobs(dependencies: PlayerJobDependencies): Array<JobDefinition<unknown>> {
  const refreshJob = createInteractivePlayerRefreshJob(dependencies)
  const rankedPulseJob = createRankedPlayerPulseJob(dependencies)
  const nameVerificationJob = createPlayerNameVerificationJob(dependencies)

  return [refreshJob, rankedPulseJob, nameVerificationJob]
}

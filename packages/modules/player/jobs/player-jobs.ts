import type { JobDefinition } from '@brawltome/queue'
import type { InteractivePlayerRefreshJobDependencies } from './interactive-player-refresh-job'
import { createInteractivePlayerRefreshJob } from './interactive-player-refresh-job'
import type { PlayerNameVerificationJobDependencies } from './player-name-verification-job'
import { createPlayerNameVerificationJob } from './player-name-verification-job'
import type { RankedPlayerPulseJobDependencies } from './ranked-player-pulse-job'
import { createRankedPlayerPulseJob } from './ranked-player-pulse-job'

export type PlayerJobDependencies = InteractivePlayerRefreshJobDependencies &
  Pick<RankedPlayerPulseJobDependencies, 'createAdmittedPulseSource'> &
  PlayerNameVerificationJobDependencies

export function createPlayerJobs(dependencies: PlayerJobDependencies): Array<JobDefinition<unknown>> {
  const refreshJob = createInteractivePlayerRefreshJob(dependencies)
  const rankedPulseJob = createRankedPlayerPulseJob(dependencies)
  const nameVerificationJob = createPlayerNameVerificationJob(dependencies)

  return [refreshJob, rankedPulseJob, nameVerificationJob]
}

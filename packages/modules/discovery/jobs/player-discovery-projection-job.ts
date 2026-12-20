import type { JobDefinition } from '@brawltome/queue'
import { playerDiscoveryProjectionContract } from './projection-contract'
import type { ProjectionJobDependencies, ProjectionPayload } from './projection-job'
import { createProjectionJob } from './projection-job'

export type PlayerDiscoveryProjectionJobDependencies = ProjectionJobDependencies

export function createPlayerDiscoveryProjectionJob(
  dependencies: PlayerDiscoveryProjectionJobDependencies,
): JobDefinition<ProjectionPayload> {
  return createProjectionJob(
    { contract: playerDiscoveryProjectionContract, failureCode: 'player_discovery_projection_failed' },
    dependencies,
  )
}

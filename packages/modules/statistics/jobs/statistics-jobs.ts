import type { JobContract, JobDefinition } from '@brawltome/queue'
import { seasonPicksContract } from './season-picks-contract'
import type { SeasonPicksJobDependencies } from './season-picks-job'
import { createSeasonPicksJob } from './season-picks-job'
import type { StatisticsCollectionJobDependencies } from './statistics-collection-job'
import { createStatisticsLifetimeCollectionJob, createStatisticsRankedCollectionJob } from './statistics-collection-job'
import {
  statisticsCollectionContract,
  statisticsLegendMetaPublicationContract,
  statisticsPublicationContract,
} from './statistics-job-contracts'
import type { StatisticsLegendMetaPublicationJobDependencies } from './statistics-legend-meta-publication-job'
import { createStatisticsLegendMetaPublicationJob } from './statistics-legend-meta-publication-job'
import type { StatisticsPublicationJobDependencies } from './statistics-publication-job'
import { createStatisticsPublicationJob } from './statistics-publication-job'

export type StatisticsJobDependencies = Omit<StatisticsCollectionJobDependencies, 'statistics'> & {
  statistics: StatisticsCollectionJobDependencies['statistics'] &
    StatisticsPublicationJobDependencies['statistics'] &
    StatisticsLegendMetaPublicationJobDependencies['statistics']
  seasonPicks: SeasonPicksJobDependencies
}

export const statisticsJobContracts: ReadonlyArray<JobContract<unknown>> = [
  statisticsCollectionContract('statistics-ranked-collection'),
  statisticsCollectionContract('statistics-lifetime-collection'),
  statisticsPublicationContract,
  statisticsLegendMetaPublicationContract,
  seasonPicksContract,
]

export function createStatisticsJobs(dependencies: StatisticsJobDependencies): Array<JobDefinition<unknown>> {
  return [
    createStatisticsRankedCollectionJob(dependencies),
    createStatisticsLifetimeCollectionJob(dependencies),
    createStatisticsPublicationJob(dependencies),
    createStatisticsLegendMetaPublicationJob(dependencies),
    createSeasonPicksJob(dependencies.seasonPicks),
  ]
}

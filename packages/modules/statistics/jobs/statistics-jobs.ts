import type { JobDefinition } from '@brawltome/queue'
import type { StatisticsCollectionJobDependencies } from './statistics-collection-job'
import { createStatisticsLifetimeCollectionJob, createStatisticsRankedCollectionJob } from './statistics-collection-job'
import type { StatisticsLegendMetaPublicationJobDependencies } from './statistics-legend-meta-publication-job'
import { createStatisticsLegendMetaPublicationJob } from './statistics-legend-meta-publication-job'
import type { StatisticsPublicationJobDependencies } from './statistics-publication-job'
import { createStatisticsPublicationJob } from './statistics-publication-job'

export type StatisticsJobDependencies = Omit<StatisticsCollectionJobDependencies, 'statistics'> & {
  statistics: StatisticsCollectionJobDependencies['statistics'] &
    StatisticsPublicationJobDependencies['statistics'] &
    StatisticsLegendMetaPublicationJobDependencies['statistics']
}

export function createStatisticsJobs(dependencies: StatisticsJobDependencies): Array<JobDefinition<unknown>> {
  return [
    createStatisticsRankedCollectionJob(dependencies),
    createStatisticsLifetimeCollectionJob(dependencies),
    createStatisticsPublicationJob(dependencies),
    createStatisticsLegendMetaPublicationJob(dependencies),
  ]
}

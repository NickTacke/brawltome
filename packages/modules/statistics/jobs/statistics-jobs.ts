import type { JobContract, JobDefinition } from '@brawltome/queue'
import { seasonPicksContract } from './season-picks-contract'
import type { SeasonPicksJobDependencies } from './season-picks-job'
import { createSeasonPicksJob } from './season-picks-job'

export type StatisticsJobDependencies = { seasonPicks: SeasonPicksJobDependencies }

export const statisticsJobContracts: ReadonlyArray<JobContract<unknown>> = [seasonPicksContract]

export function createStatisticsJobs({ seasonPicks }: StatisticsJobDependencies): Array<JobDefinition<unknown>> {
  return [createSeasonPicksJob(seasonPicks)]
}

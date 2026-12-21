import type { JobContract, JobDefinition, SourceAdmitter } from '@brawltome/queue'
import { clanRefreshContract } from './clan-refresh-contract'
import type { ClanRefreshJobDependencies } from './clan-refresh-job'
import { createClanRefreshJob } from './clan-refresh-job'
import { clanWeeklySnapshotContract } from './clan-weekly-snapshot-contract'
import type { ClanWeeklySnapshotJobDependencies } from './clan-weekly-snapshot-job'
import { createClanWeeklySnapshotJob } from './clan-weekly-snapshot-job'
import type { ClanSource } from './refresh-clan'

export type ClanJobDependencies = {
  clans: ClanRefreshJobDependencies['clans']
  // the Brawlhalla client, with every call going through the running job's admission
  createAdmittedSource: (admitSource: SourceAdmitter) => ClanSource
  weeklySnapshot: Omit<ClanWeeklySnapshotJobDependencies, 'createAdmittedSource'>
}

export const clanJobContracts: ReadonlyArray<JobContract<unknown>> = [clanRefreshContract, clanWeeklySnapshotContract]

export function createClanJobs(dependencies: ClanJobDependencies): Array<JobDefinition<unknown>> {
  const { clans, createAdmittedSource, weeklySnapshot } = dependencies

  const refreshJob = createClanRefreshJob({ clans, createAdmittedSource })
  const weeklySnapshotJob = createClanWeeklySnapshotJob({ ...weeklySnapshot, createAdmittedSource })

  return [refreshJob, weeklySnapshotJob]
}

import type { JobDefinition, SourceAdmitter } from '@brawltome/queue'
import type { ClanRefreshJobDependencies } from './clan-refresh-job'
import { createClanRefreshJob } from './clan-refresh-job'
import type { ClanWeeklySnapshotJobDependencies } from './clan-weekly-snapshot-job'
import { createClanWeeklySnapshotJob } from './clan-weekly-snapshot-job'
import type { ClanSource } from './refresh-clan'

export type ClanJobDependencies = {
  clans: ClanRefreshJobDependencies['clans']
  // the Brawlhalla client, with every call going through the running job's admission
  createAdmittedSource: (admitSource: SourceAdmitter) => ClanSource
  weeklySnapshot: Omit<ClanWeeklySnapshotJobDependencies, 'createAdmittedSource'>
}

export function createClanJobs(dependencies: ClanJobDependencies): Array<JobDefinition<unknown>> {
  const { clans, createAdmittedSource, weeklySnapshot } = dependencies

  const refreshJob = createClanRefreshJob({ clans, createAdmittedSource })
  const weeklySnapshotJob = createClanWeeklySnapshotJob({ ...weeklySnapshot, createAdmittedSource })

  return [refreshJob, weeklySnapshotJob]
}

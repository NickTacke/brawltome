import type { JobContract, JobDefinition, SourceAdmitter } from '@brawltome/queue'
import { clanLeaderboardContract, clanLeaderboardRefreshContract } from './clan-leaderboard-contracts'
import type { ClanLeaderboardSource } from './clan-leaderboard-job'
import { createClanLeaderboardJob } from './clan-leaderboard-job'
import type { ClanLeaderboardRefreshJobDependencies } from './clan-leaderboard-refresh-job'
import { createClanLeaderboardRefreshJob } from './clan-leaderboard-refresh-job'
import { clanRefreshContract } from './clan-refresh-contract'
import type { ClanRefreshJobDependencies } from './clan-refresh-job'
import { createClanRefreshJob } from './clan-refresh-job'
import { clanWeeklySnapshotContract } from './clan-weekly-snapshot-contract'
import type { ClanWeeklySnapshotJobDependencies } from './clan-weekly-snapshot-job'
import { createClanWeeklySnapshotJob } from './clan-weekly-snapshot-job'
import type { ClanSource } from './refresh-clan'

export type ClanJobSource = ClanSource & ClanLeaderboardSource

export type ClanJobDependencies = {
  clans: ClanRefreshJobDependencies['clans']
  // the Brawlhalla client, with every call going through the running job's admission
  createAdmittedSource: (admitSource: SourceAdmitter) => ClanJobSource
  weeklySnapshot: Omit<ClanWeeklySnapshotJobDependencies, 'createAdmittedSource'>
  leaderboard: Omit<ClanLeaderboardRefreshJobDependencies, 'clans' | 'createAdmittedSource'>
}

export const clanJobContracts: ReadonlyArray<JobContract<unknown>> = [
  clanRefreshContract,
  clanWeeklySnapshotContract,
  clanLeaderboardContract,
  clanLeaderboardRefreshContract,
]

export function createClanJobs(dependencies: ClanJobDependencies): Array<JobDefinition<unknown>> {
  const { clans, createAdmittedSource, weeklySnapshot, leaderboard } = dependencies

  return [
    createClanRefreshJob({ clans, createAdmittedSource }),
    createClanWeeklySnapshotJob({ ...weeklySnapshot, createAdmittedSource }),
    createClanLeaderboardJob({ ...leaderboard, createAdmittedSource }),
    createClanLeaderboardRefreshJob({ ...leaderboard, clans, createAdmittedSource }),
  ]
}

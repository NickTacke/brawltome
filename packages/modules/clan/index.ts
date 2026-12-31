import type { ApiKeysRuntime } from '@brawltome/api-keys'
import type { BrawltomeModule } from '@brawltome/foundation'
import { createClanProcedures } from './api/procedures'
import { guildsSection } from './api/reference'
import { initializeClans } from './migrations/0001-initialize-clans'
import { addClanDiscoveryFacts } from './migrations/0002-add-discovery-facts'
import { addV2ClanImportEvidence } from './migrations/0003-add-v2-import-evidence'
import { allowSparseClanMembers } from './migrations/0004-allow-sparse-members'
import { addClanWeeklySnapshots } from './migrations/0005-add-weekly-snapshots'
import { addClanLeaderboardRanks } from './migrations/0006-add-leaderboard-ranks'
import { addClanPreviousRanks } from './migrations/0007-add-previous-ranks'
import { addClanRatings } from './migrations/0008-add-ratings'
import { addRankedClanWeeks } from './migrations/0009-rank-guilds-by-week'

export { toClanProfileContract } from './api/clan-profile-contract'
export { createPostgresClanDiscoverySource } from './db/postgres-clan-discovery-source'
export { type ClanQueries, createPostgresClans } from './db/postgres-clans'
export { createPostgresWeeklySnapshots, type PostgresWeeklySnapshots } from './db/postgres-weekly-snapshots'
export type { ClanProvenance } from './domain/provenance'
export { type ClanJobDependencies, type ClanJobSource, clanJobContracts, createClanJobs } from './jobs/clan-jobs'
export { clanLeaderboardContract, clanLeaderboardRefreshContract } from './jobs/clan-leaderboard-contracts'
export { clanLeaderboardIntervalMs } from './jobs/clan-leaderboard-job'
export { clanLeaderboardRefreshIntervalMs } from './jobs/clan-leaderboard-refresh-job'
export {
  type CreateClanLeaderboardSchedule,
  reconcileClanLeaderboardRefreshSchedule,
  reconcileClanLeaderboardSchedule,
} from './jobs/clan-leaderboard-schedules'
export { clanRefreshContract } from './jobs/clan-refresh-contract'
export {
  type ClanRefreshReservations,
  createClanRefreshReservations,
  reserveClanRefresh,
} from './jobs/clan-refresh-reservation'
export { clanWeeklySnapshotContract } from './jobs/clan-weekly-snapshot-contract'
export { clanWeeklySnapshotIntervalMs, defaultClanWeeklySnapshotSliceGuilds } from './jobs/clan-weekly-snapshot-job'
export {
  type CreateClanWeeklySnapshotSchedule,
  reconcileClanWeeklySnapshotSchedule,
} from './jobs/clan-weekly-snapshot-schedule'
export type { ClanSource } from './jobs/refresh-clan'
export { requestInteractiveClanRefresh } from './refresh/interactive-refresh'
export { planClanRefresh } from './refresh/refresh-plan'

const migrations = [
  initializeClans,
  addClanDiscoveryFacts,
  addV2ClanImportEvidence,
  allowSparseClanMembers,
  addClanWeeklySnapshots,
  addClanLeaderboardRanks,
  addClanPreviousRanks,
  addClanRatings,
  addRankedClanWeeks,
] as const

export const clanModule = {
  // a literal, so the API router can serve the procedures under this name with their types
  name: 'clan' as const,
  dependsOn: ['api-keys', 'queue'],
  migrations,
  routes: createClanProcedures,
  publicApi: guildsSection,
} satisfies BrawltomeModule<ApiKeysRuntime>

import type { BrawltomeModule } from '@brawltome/foundation'
import { createClanProcedures } from './api/procedures'
import { initializeClans } from './migrations/0001-initialize-clans'
import { addClanDiscoveryFacts } from './migrations/0002-add-discovery-facts'
import { addV2ClanImportEvidence } from './migrations/0003-add-v2-import-evidence'
import { allowSparseClanMembers } from './migrations/0004-allow-sparse-members'
import { addClanWeeklySnapshots } from './migrations/0005-add-weekly-snapshots'

export { toClanProfileContract } from './api/clan-profile-contract'
export { createPostgresClanDiscoverySource } from './db/postgres-clan-discovery-source'
export { type ClanQueries, createPostgresClans } from './db/postgres-clans'
export { createPostgresWeeklySnapshots, type PostgresWeeklySnapshots } from './db/postgres-weekly-snapshots'
export type { ClanProvenance } from './domain/provenance'
export { clanRefreshContract } from './jobs/clan-refresh-contract'
export {
  type ClanRefreshJobDependencies,
  createClanRefreshJob,
} from './jobs/clan-refresh-job'
export {
  type ClanRefreshReservations,
  createClanRefreshReservations,
  reserveClanRefresh,
} from './jobs/clan-refresh-reservation'
export { clanWeeklySnapshotContract } from './jobs/clan-weekly-snapshot-contract'
export {
  type ClanWeeklySnapshotJobDependencies,
  clanWeeklySnapshotIntervalMs,
  createClanWeeklySnapshotJob,
  defaultClanWeeklySnapshotSliceGuilds,
} from './jobs/clan-weekly-snapshot-job'
export { reconcileClanWeeklySnapshotSchedule } from './jobs/clan-weekly-snapshot-schedule'
export type { ClanSource } from './jobs/refresh-clan'
export {
  type ClanRequester,
  type ClanRequesterAdmission,
  type ClanRequesterResolution,
  type InteractiveClanRefreshRequest,
  requestInteractiveClanRefresh,
} from './refresh/interactive-refresh'
export { type ClanRefreshPlan, planClanRefresh } from './refresh/refresh-plan'

const migrations = [
  initializeClans,
  addClanDiscoveryFacts,
  addV2ClanImportEvidence,
  allowSparseClanMembers,
  addClanWeeklySnapshots,
] as const

export const clanModule = {
  // a literal, so the API router can serve the procedures under this name with their types
  name: 'clan' as const,
  dependsOn: ['queue'],
  migrations,
  routes: createClanProcedures,
} satisfies BrawltomeModule

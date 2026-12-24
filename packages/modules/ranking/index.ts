import type { BrawltomeModule } from '@brawltome/foundation'
import { createRankingProcedures } from './api/procedures'
import { initializeImmutable1v1Snapshots } from './migrations/0001-immutable-1v1-snapshots'
import { addSupportedLeaderboardModes } from './migrations/0002-add-supported-modes'
import { addV2LegacyRankingImport } from './migrations/0003-add-v2-legacy-import'
import { addLeaderboardProviderCompatibility } from './migrations/0004-add-provider-compatibility'
import { indexLegacyRankingEvaluation } from './migrations/0005-index-legacy-evaluation'
import { supportCouchLeaderboardTeams } from './migrations/0006-support-couch-teams'
import { allowEmptyRegionalLeaderboardSnapshots } from './migrations/0007-allow-empty-regional-snapshots'
import { dropRedundantSnapshotRowIndexes } from './migrations/0008-drop-redundant-snapshot-row-indexes'
import { expireV1RankingGenerations } from './migrations/0009-expire-v1-generations'
import { bitmapRetentionDelete } from './migrations/0010-bitmap-retention-delete'
import { retentionDeleteWithoutSeqScan } from './migrations/0011-retention-delete-without-seqscan'
import { statementLevelRowImmutability } from './migrations/0012-statement-level-row-immutability'
import { moveEffectTables } from './migrations/0013-move-effect-tables'
import { dropEffectTableCompatibility } from './migrations/0014-drop-effect-table-compatibility'
import { publishRegionsApart } from './migrations/0015-publish-regions-apart'
import { cascadeLeaderboardEffects } from './migrations/0016-cascade-leaderboard-effects'
import { addHourlyGames } from './migrations/0017-add-hourly-games'

export { enrichLeaderboardEntries } from './api/enrich-leaderboard-entries'
export {
  type LeaderboardConfig,
  type LeaderboardDeepCrawlConfig,
  type RankingConfig,
  type RankingRetentionConfig,
  readRankingConfig,
} from './config'
export { type BoardPlaces, readBoardPlaces } from './db/board-places'
export { type BoardPlayer, type PlayerBoardRanks, readPlayerBoardRanks } from './db/player-board-ranks'
export { createPostgresRanking, type PostgresRanking } from './db/postgres-ranking'
export {
  type LeaderboardDeepCrawlStanding,
  type LeaderboardDeepCrawlTeam,
  leaderboardDeepCrawlStandings,
  leaderboardDeepCrawlTeams,
} from './domain/deep-crawl-standings'
export {
  defaultLeaderboardIntervalMs,
  defaultLeaderboardPageDepth,
  type LeaderboardOperationKind,
  leaderboardModeFromOperationKind,
  maxLeaderboardPageDepth,
} from './domain/leaderboard-operation'
export {
  LeaderboardCandidateError,
  type LeaderboardGenerationCandidate,
  LeaderboardLeaseLostError,
  type LeaderboardScope,
  type PublishedLeaderboardRow,
  type PublishedRegionalBoard,
  type RankingPublicationAuthorization,
  type RankingPublicationStore,
  regionPublicationKey,
} from './domain/leaderboard-publication'
export {
  type LeaderboardMode,
  type LeaderboardPageSource,
  LeaderboardSourceError,
  leaderboardModes,
  type RegionalLeaderboardScope,
  regionalLeaderboardScopes,
} from './domain/leaderboard-source'
export {
  type LeaderboardView,
  type PlayerValhallanEvidence,
  type PlayerValhallanQueries,
  type RankingQueries,
  type RecentActivityEntry,
  type RecentActivityView,
  type RecentMoversQueries,
  type RecentMoversView,
} from './domain/leaderboard-views'
export { collectAndPublishLeaderboardGeneration } from './jobs/collect-leaderboard-generation'
export { createLeaderboardDeepCrawlProgress } from './jobs/deep-crawl-progress'
export { createLeaderboardCollectionJob } from './jobs/leaderboard-collection-job'
export { defaultDeepCrawlSlicePages } from './jobs/leaderboard-deep-crawl-job'
export { leaderboardCollectionContract, leaderboardDeepCrawlContract } from './jobs/leaderboard-job-contracts'
export {
  type LeaderboardDeepCrawlMode,
  type LeaderboardOperationPayload,
  leaderboardDeepCrawlRegions,
} from './jobs/leaderboard-payloads'
export {
  type CreateLeaderboardDeepCrawlSchedule,
  type CreateLeaderboardSchedule,
  disableLeaderboardDeepCrawlSchedule,
  reconcileLeaderboardDeepCrawlSchedule,
  reconcileLeaderboardSchedule,
} from './jobs/leaderboard-schedules'
export { createRankingJobs, type RankingJobDependencies, rankingJobContracts } from './jobs/ranking-jobs'
export { type RankingRetentionPayload, rankingRetentionContract } from './jobs/ranking-retention-contract'
export { createRankingRetentionJob } from './jobs/ranking-retention-job'
export {
  type CreateRankingRetentionSchedule,
  disableRankingRetentionSchedule,
  reconcileRankingRetentionSchedule,
} from './jobs/retention-schedule'
export { createHourlyGamesRecorder } from './planners/hourly-games-recorder'
export {
  maxRankingRetentionBatch,
  maxRankingRetentionHours,
  minRankingRetentionHours,
  type RankingRetentionAuthorization,
  type RankingRetentionInput,
  type RankingRetentionResult,
} from './retention'
export { fetchLeaderboardPage } from './source/brawlhalla-v1-client'

const migrations = [
  initializeImmutable1v1Snapshots,
  addSupportedLeaderboardModes,
  addV2LegacyRankingImport,
  addLeaderboardProviderCompatibility,
  indexLegacyRankingEvaluation,
  supportCouchLeaderboardTeams,
  allowEmptyRegionalLeaderboardSnapshots,
  dropRedundantSnapshotRowIndexes,
  expireV1RankingGenerations,
  bitmapRetentionDelete,
  retentionDeleteWithoutSeqScan,
  statementLevelRowImmutability,
  moveEffectTables,
  dropEffectTableCompatibility,
  publishRegionsApart,
  cascadeLeaderboardEffects,
  addHourlyGames,
] as const

export const rankingModule = {
  // a literal, so the API router can serve the procedures under this name with their types
  name: 'ranking' as const,
  dependsOn: ['queue', 'player'],
  migrations,
  routes: createRankingProcedures,
} satisfies BrawltomeModule

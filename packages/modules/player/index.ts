import type { BrawltomeModule } from '@brawltome/foundation'
import { createPlayerProcedures } from './api/procedures'
import { playersSection } from './api/reference'
import type { PlayerRuntime } from './api/runtime'
import { initializePlayersSchema } from './migrations/0001-initialize-schema'
import { addInteractiveRefreshEffects } from './migrations/0002-add-interactive-refresh-effects'
import { addCanonicalRankedState } from './migrations/0003-add-canonical-ranked-state'
import { addCanonicalCareerState } from './migrations/0004-add-canonical-career-state'
import { addDiscoveryFacts } from './migrations/0005-add-discovery-facts'
import { addRankedPulseOverlays } from './migrations/0006-add-ranked-pulse-overlays'
import { addV2PlayerImport } from './migrations/0007-add-v2-player-import'
import { addLegacyBestLegend } from './migrations/0008-add-legacy-best-legend'
import { addCareerGuild } from './migrations/0009-add-career-guild'
import { allowRankedWithoutIdentity } from './migrations/0010-allow-ranked-without-identity'
import { reconcileCareerNameMojibake } from './migrations/0011-reconcile-career-name-mojibake'
import { addHistoricalCareerSource } from './migrations/0012-add-historical-career-source'
import { addCompactReferenceImport } from './migrations/0013-add-compact-reference-import'
import { addLeaderboardNameObservations } from './migrations/0014-add-leaderboard-name-observations'
import { addNameVerifications } from './migrations/0015-add-name-verifications'
import { addCareerLegendsBestOrderIndex } from './migrations/0016-add-career-legends-best-order-index'
import { addLeaderboardRankedObservations } from './migrations/0017-add-leaderboard-ranked-observations'
import { addProfileViewDays } from './migrations/0018-add-profile-view-days'
import { addLeaderboardTeamModeObservations } from './migrations/0019-add-leaderboard-team-mode-observations'
import { addLeaderboardTeamObservationsSecondPlayerIndex } from './migrations/0020-add-leaderboard-team-observations-second-player-index'
import { movePrimaryMonitoringWatermark } from './migrations/0021-move-primary-monitoring-watermark'
import { dropPrimaryMonitoringWatermarkView } from './migrations/0022-drop-primary-monitoring-watermark-view'
import { addTeammateNameSignals } from './migrations/0023-add-teammate-name-signals'
import { dropRankedPulseTables } from './migrations/0024-drop-ranked-pulse-tables'
import { addLadderDays } from './migrations/0025-add-ladder-days'
import { addStandingHistory } from './migrations/0026-add-standing-history'
import { dropForeignLegacyReading } from './migrations/0027-drop-foreign-legacy-reading'

export { mapMainLegend } from './api/map-player'
export { mapPlayerRankedProfile } from './api/map-ranked-profile'
export { readPlayerRankedProfile } from './api/read-ranked-profile'
export type { PlayerRuntime } from './api/runtime'
export { type PlayerConfig, readPlayerConfig } from './config'
export { createPostgresPlayerFreshness, type PostgresPlayerFreshness } from './db/background-refresh/freshness'
export {
  createPostgresProfileViews,
  type PostgresProfileViews,
  type ProfileViewDemand,
} from './db/background-refresh/profile-views'
export { createPostgresRankedCoverage, type PostgresRankedCoverage } from './db/background-refresh/read-ranked-coverage'
export {
  type CanonicalCareerEffect,
  createPostgresCareerPlayers,
  type PostgresCareerPlayers,
} from './db/career/postgres-career-players'
export { type PlayerGuild, readPlayerGuilds } from './db/career/read-player-guilds'
export {
  createPostgresPlayerDiscoverySource,
  type PostgresPlayerDiscoverySource,
} from './db/discovery/postgres-discovery-source'
export {
  createPostgresLeaderboardRanked,
  type LeaderboardRankedObservation,
  type LeaderboardRankedStanding,
  type LeaderboardTeamObservation,
  type LeaderboardTeamStanding,
  type PostgresLeaderboardRanked,
} from './db/ladder/leaderboard-ranked'
export { type LadderPlayer, type LadderStanding, readLadderPlayers } from './db/ladder/read-players'
export { createSeasonStartsReader, readSeasonStarts } from './db/ladder/read-season-starts'
export { createSeasonRatingsReader } from './db/ladder/season-ratings-reader'
export {
  type LegendFloors,
  type LegendLook,
  type LegendStanding,
  readRefreshedLegendLooks,
} from './db/legends/read-legend-looks'
export { readSeasonPicks, type SeasonPicks } from './db/legends/read-season-picks'
export { findPlayersNamed } from './db/names/find-players-named'
export {
  createPostgresLeaderboardPlayerNames,
  type LeaderboardPlayerName,
  type PostgresLeaderboardPlayerNames,
} from './db/names/leaderboard-names'
export {
  createPostgresPlayerNameVerifications,
  type NameVerificationBacklog,
  type NameVerificationCandidate,
  type NameVerificationOutcome,
  type NameVerificationPolicy,
  type NameVerificationPreparation,
  type PostgresPlayerNameVerifications,
} from './db/names/name-verification'
export { createPostgresPlayerReferences } from './db/names/player-references'
export { createPostgresRankedPlayers, type PostgresRankedPlayers } from './db/ranked/postgres-ranked-players'
export { createPlayerStandingsReader, type PlayerStandingsReader } from './db/standings/player-standings-reader'
export type { LadderHistory, PlayerHistoryInput } from './db/standings/read-player-history'
export type { PlayerStandings } from './db/standings/read-player-standings'
export {
  type CanonicalPlayerNameEvidence,
  isUsablePlayerName,
  type PlayerReference,
  type PlayerReferenceQueries,
  selectCanonicalPlayerName,
} from './domain/canonical-name'
export {
  CAREER_FRESHNESS_SECONDS,
  type CareerPlayerProfile,
  type CareerPlayerQueries,
  type CareerSnapshot,
  type CareerSnapshotSource,
  careerFreshness,
} from './domain/career-profile'
export type {
  PlayerDiscoveryEvent,
  PlayerDiscoveryFact,
  PlayerDiscoverySnapshot,
  PlayerDiscoverySnapshotStream,
  PlayerDiscoverySource,
} from './domain/discovery-facts'
export { type PlaySession, playSessions } from './domain/play-sessions'
export type { KnownPlayer } from './domain/player-names'
export { officialTier, type SeasonStanding } from './domain/player-standing'
export {
  coverageBandOf,
  type DueCoverageRefresh,
  dueCoverageRefreshes,
  isCoverageFresh,
  type RankedCoverageAge,
  type RankedCoverageAttempt,
  type RankedCoverageBand,
  type RankedCoverageCandidate,
  type RankedCoverageSummary,
  rankedCoverageAges,
  rankedCoverageBands,
  rankedCoverageMinimumRating,
  rankedCoveragePolicy,
  summarizeCoverage,
} from './domain/ranked-coverage-policy'
export {
  type MainLegend,
  RANKED_FRESHNESS_SECONDS,
  type RankedPlayerProfile,
  type RankedPlayerQueries,
  type RankedSnapshot,
  rankedFreshness,
} from './domain/ranked-profile'
export type { CanonicalRankedEffect } from './domain/ranked-write'
export type { HistoryPoint, LadderPoints } from './domain/rating-history'
export { firstDetectedSeason } from './domain/season-starts'
export { interactivePlayerRefreshContract } from './jobs/interactive-player-refresh-contract'
export {
  createInteractivePlayerRefreshJob,
  type InteractivePlayerRefreshJobDependencies,
} from './jobs/interactive-player-refresh-job'
export { createPlayerJobs, type PlayerJobDependencies, playerJobContracts } from './jobs/player-jobs'
export { playerNameVerificationContract } from './jobs/player-name-verification-contract'
export {
  createPlayerNameVerificationJob,
  type PlayerNameVerificationPayload,
} from './jobs/player-name-verification-job'
export {
  createPlayerRefreshReservations,
  type PlayerRefreshReservations,
} from './jobs/player-refresh-reservation'
export {
  type PrimaryMonitoringSnapshot,
  reconcilePrimaryMonitoring,
} from './jobs/primary-monitoring-schedules'
export {
  createRankedCoverageRefreshes,
  type RankedCoverageRefreshes,
} from './jobs/ranked-coverage-refreshes'
export {
  createRecentlyViewedRefreshes,
  type FreshnessAttempt,
  type RefreshRequestDemand,
} from './jobs/recently-viewed-refreshes'
export { createFreshnessPlanner } from './planners/freshness-planner'
export { createLadderDayRecorder } from './planners/ladder-day-recorder'
export {
  createPlayerNameVerificationExecutor,
  createPlayerNameVerificationPlanner,
  sourceBudgetOpen,
} from './planners/player-name-verification'
export { createRankedCoveragePlanner } from './planners/ranked-coverage-planner'
export { createRefreshEffectPruner } from './planners/refresh-effect-pruner'
export { refreshCanonicalCareerPlayer, type V0CareerSource } from './refresh/career-section'
export {
  type AdmittableRequester,
  type InteractivePlayerRefreshRequest,
  type RequesterAdmission,
  type RequesterResolution,
  requestInteractivePlayerRefresh,
} from './refresh/interactive-refresh'
export {
  refreshCanonicalRankedPlayer,
  type V0RankedSource,
} from './refresh/ranked-section'
export {
  desktopPlayerRefreshKey,
  type PlayerRefreshPlan,
  type PlayerRefreshSection,
  planPlayerRefresh,
} from './refresh/refresh-plan'
export {
  createPlayerRefreshSettledListener,
  type PlayerRefreshSettled,
  playerRefreshSettledChannel,
} from './refresh/refresh-settled'
export {
  createSteamPlayerEvidenceResolver,
  type SteamPlayerEvidence,
  type SteamPlayerEvidenceResolver,
} from './source/steam-player-evidence'

const migrations = [
  initializePlayersSchema,
  addInteractiveRefreshEffects,
  addCanonicalRankedState,
  addCanonicalCareerState,
  addDiscoveryFacts,
  addRankedPulseOverlays,
  addV2PlayerImport,
  addLegacyBestLegend,
  addCareerGuild,
  allowRankedWithoutIdentity,
  reconcileCareerNameMojibake,
  addHistoricalCareerSource,
  addCompactReferenceImport,
  addLeaderboardNameObservations,
  addNameVerifications,
  addCareerLegendsBestOrderIndex,
  addLeaderboardRankedObservations,
  addProfileViewDays,
  addLeaderboardTeamModeObservations,
  addLeaderboardTeamObservationsSecondPlayerIndex,
  movePrimaryMonitoringWatermark,
  dropPrimaryMonitoringWatermarkView,
  addTeammateNameSignals,
  dropRankedPulseTables,
  addLadderDays,
  addStandingHistory,
  dropForeignLegacyReading,
] as const

export const playerModule = {
  // a literal, so the API router can serve the procedures under this name with their types
  name: 'player' as const,
  dependsOn: ['api-keys', 'queue'],
  migrations,
  routes: createPlayerProcedures,
  publicApi: playersSection,
} satisfies BrawltomeModule<PlayerRuntime>

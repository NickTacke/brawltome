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
import { markPastValhallans } from './migrations/0028-mark-past-valhallans'

export { mapMainLegend } from './api/map-player'
export { mapPlayerRankedProfile } from './api/map-ranked-profile'
export { playerNotFound } from './api/players'
export { readPlayerRankedProfile } from './api/read-ranked-profile'
export type { PlayerRuntime } from './api/runtime'
export { readPlayerConfig } from './config'
export { createPostgresPlayerFreshness } from './db/background-refresh/freshness'
export { createPostgresProfileViews } from './db/background-refresh/profile-views'
export { createPostgresRankedCoverage } from './db/background-refresh/read-ranked-coverage'
export { createPostgresCareerPlayers } from './db/career/postgres-career-players'
export { type PlayerGuild, readPlayerGuilds } from './db/career/read-player-guilds'
export { createPostgresPlayerDiscoverySource } from './db/discovery/postgres-discovery-source'
export {
  createPostgresLeaderboardRanked,
  type LeaderboardRankedStanding,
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
export { createPostgresLeaderboardPlayerNames } from './db/names/leaderboard-names'
export { createPostgresPlayerNameVerifications } from './db/names/name-verification'
export { createPostgresPlayerReferences } from './db/names/player-references'
export { createPostgresRankedPlayers } from './db/ranked/postgres-ranked-players'
export { createPlayerStandingsReader, type PlayerStandingsReader } from './db/standings/player-standings-reader'
export type { PlayerStandings } from './db/standings/read-player-standings'
export type { PlayerReference, PlayerReferenceQueries } from './domain/canonical-name'
export type { CareerPlayerQueries } from './domain/career-profile'
export { officialTier } from './domain/player-standing'
export type { RankedPlayerProfile, RankedPlayerQueries, RankedSnapshot } from './domain/ranked-profile'
export { firstDetectedSeason } from './domain/season-starts'
export { interactivePlayerRefreshContract } from './jobs/interactive-player-refresh-contract'
export {
  createInteractivePlayerRefreshJob,
  type InteractivePlayerRefreshJobDependencies,
} from './jobs/interactive-player-refresh-job'
export { createPlayerJobs, type PlayerJobDependencies, playerJobContracts } from './jobs/player-jobs'
export { playerNameVerificationContract } from './jobs/player-name-verification-contract'
export { createPlayerNameVerificationJob } from './jobs/player-name-verification-job'
export {
  createPlayerRefreshReservations,
  type PlayerRefreshReservations,
} from './jobs/player-refresh-reservation'
export {
  type PrimaryMonitoringSnapshot,
  reconcilePrimaryMonitoring,
} from './jobs/primary-monitoring-schedules'
export { createRankedCoverageRefreshes } from './jobs/ranked-coverage-refreshes'
export { createRecentlyViewedRefreshes } from './jobs/recently-viewed-refreshes'
export { createFreshnessPlanner } from './planners/freshness-planner'
export { createLadderDayRecorder } from './planners/ladder-day-recorder'
export {
  createPlayerNameVerificationExecutor,
  createPlayerNameVerificationPlanner,
  sourceBudgetOpen,
} from './planners/player-name-verification'
export { createRankedCoveragePlanner } from './planners/ranked-coverage-planner'
export { createRefreshEffectPruner } from './planners/refresh-effect-pruner'
export { refreshCanonicalCareerPlayer } from './refresh/career-section'
export { requestInteractivePlayerRefresh } from './refresh/interactive-refresh'
export { refreshCanonicalRankedPlayer } from './refresh/ranked-section'
export { desktopPlayerRefreshKey, planPlayerRefresh } from './refresh/refresh-plan'
export {
  createPlayerRefreshSettledListener,
  type PlayerRefreshSettled,
  playerRefreshSettledChannel,
} from './refresh/refresh-settled'
export { createSteamPlayerEvidenceResolver } from './source/steam-player-evidence'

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
  markPastValhallans,
] as const

export const playerModule = {
  // a literal, so the API router can serve the procedures under this name with their types
  name: 'player' as const,
  dependsOn: ['api-keys', 'queue'],
  migrations,
  routes: createPlayerProcedures,
  publicApi: playersSection,
} satisfies BrawltomeModule<PlayerRuntime>

import type { BrawltomeModule } from '@brawltome/foundation'
import { createReplayProcedures } from './api/procedures'
import { replaysSection } from './api/reference'
import type { ReplaysRuntime } from './api/runtime'
import { createReplays } from './migrations/0001-create-replays'
import { addWorkerReports } from './migrations/0002-add-worker-reports'
import { addArt } from './migrations/0003-add-art'
import { allowNoScore } from './migrations/0004-allow-no-score'
import { indexRecentMatches } from './migrations/0005-index-recent-matches'
import { addHasTimeline } from './migrations/0006-add-has-timeline'
import { addSetIndexes } from './migrations/0007-add-set-indexes'
import { addExtracts } from './migrations/0008-add-extracts'
import { restoreParsedAt } from './migrations/0009-restore-parsed-at'
import { addSetSwitch } from './migrations/0010-add-set-switch'
import { addListFields } from './migrations/0011-add-list-fields'
import { addLowPriority } from './migrations/0012-add-low-priority'
import { addKeptUntil } from './migrations/0013-add-kept-until'
import { addListedAt } from './migrations/0014-add-listed-at'
import { addIsPrivate } from './migrations/0015-add-is-private'
import { indexFileArrivals } from './migrations/0016-index-file-arrivals'
import { moveClientTables } from './migrations/0017-move-client-tables'
import { addSkinId } from './migrations/0018-add-skin-id'
import { addStartingStocks } from './migrations/0019-add-starting-stocks'
import { addBuildRereads } from './migrations/0020-add-build-rereads'
import { addByApp } from './migrations/0021-add-by-app'
import { createReplayApi } from './migrations/replay-api/0001-create-replay-api'
import { addParses } from './migrations/replay-api/0002-add-parses'
import { addClientRequestLimits } from './migrations/replay-api/0003-add-client-request-limits'
import { addPublicClients } from './migrations/replay-api/0004-add-public-clients'
import { addVisibility } from './migrations/replay-api/0005-add-visibility'
import { handOverParses } from './migrations/replay-api/0006-hand-over-parses'
import { moveKeys } from './migrations/replay-api/0007-move-keys'
import { addDailyFiles } from './migrations/replay-api/0008-add-daily-files'

export { acceptsGzip } from './api/accept-encoding'
export type { ReplaysRuntime } from './api/runtime'
export type { ClaimedArtJob, ReadArtOutcome, ReplayArtJobs } from './art'
export type { ArtMap, ArtResult, PackedArtResult } from './art-complete'
export type { ArtFailure, ArtFailureCode, ArtJobKind } from './art-lease'
export { type ArtReadDeps, readParseArt } from './art-read'
export type { StoreArtOutcome } from './art-upload'
export { type ReplaysConfig, readReplaysConfig } from './config'
export { readReplayUsage } from './db/clients/usage'
export { canUseReplays, type ReplayAccess } from './domain/access'
export type { ArtHosts } from './domain/art/art-addresses'
export { parseArtPath } from './domain/art/art-paths'
export * from './domain/keys'
export * from './domain/limits'
export type { ObjectStore } from './domain/object-store'
export { canSendAgain } from './domain/rejection'
export { readMatchInsightsFor } from './insights'
export {
  type ClaimedJob,
  type CompleteOutcome,
  createReplayJobs,
  type JobFailureCode,
  type JobKind,
  type ReplayJobs,
} from './jobs'
export { createMatchArt, type MatchArt, type MatchArtFile } from './match-art'
export { keepMatch } from './match-expiry'
export type { ReplaysDeps, WorkerReport } from './model'
export { type PlaybackTimeline, trimPlaybackTimeline } from './playback'
export { inspectReplayQueue, type ReplayQueueInspection } from './queue-inspection'
export { readUpload, type UploadState } from './reads'
export { readPatchNotes } from './source/brawlhalla-news'
export { type UploadFile, type UploadOutcome, type UploadRejectionCode, uploadReplays } from './upload'

const migrations = [
  createReplays,
  addWorkerReports,
  addArt,
  allowNoScore,
  indexRecentMatches,
  addHasTimeline,
  addSetIndexes,
  addExtracts,
  restoreParsedAt,
  addSetSwitch,
  addListFields,
  addLowPriority,
  addKeptUntil,
  addListedAt,
  addIsPrivate,
  indexFileArrivals,
  // the client tables, from when they were a module of their own
  createReplayApi,
  addParses,
  addClientRequestLimits,
  addPublicClients,
  addVisibility,
  handOverParses,
  moveKeys,
  addDailyFiles,
  moveClientTables,
  addSkinId,
  addStartingStocks,
  addBuildRereads,
  addByApp,
] as const

export const replaysModule = {
  name: 'replays' as const,
  dependsOn: ['accounts', 'api-keys'],
  migrations,
  formerOwners: ['replay-api'],
  routes: createReplayProcedures,
  publicApi: replaysSection,
} satisfies BrawltomeModule<ReplaysRuntime>

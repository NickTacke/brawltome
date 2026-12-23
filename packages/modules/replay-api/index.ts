import type { BrawltomeModule } from '@brawltome/foundation'
import { createReplayApiProcedures } from './api/procedures'
import { replayApiSection } from './api/reference'
import type { ReplayApiRuntime } from './api/runtime'
import { createReplayApi } from './migrations/0001-create-replay-api'
import { addParses } from './migrations/0002-add-parses'
import { addClientRequestLimits } from './migrations/0003-add-client-request-limits'
import { addPublicClients } from './migrations/0004-add-public-clients'
import { addVisibility } from './migrations/0005-add-visibility'
import { handOverParses } from './migrations/0006-hand-over-parses'
import { moveKeys } from './migrations/0007-move-keys'
import { addDailyFiles } from './migrations/0008-add-daily-files'

export { acceptsGzip } from './accept-encoding'
export type { ReplayApiRuntime } from './api/runtime'
export { readReplayUsage } from './usage'

const migrations = [
  createReplayApi,
  addParses,
  addClientRequestLimits,
  addPublicClients,
  addVisibility,
  handOverParses,
  moveKeys,
  addDailyFiles,
] as const

export const replayApiModule = {
  name: 'replay-api' as const,
  dependsOn: ['api-keys', 'replays'],
  migrations,
  routes: createReplayApiProcedures,
  publicApi: replayApiSection,
} satisfies BrawltomeModule<ReplayApiRuntime>

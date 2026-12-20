import type { BrawltomeModule } from '@brawltome/foundation'
import { createReplayApiProcedures } from './api/procedures'
import { replayApiSection } from './api/reference'
import { createReplayApi } from './migrations/0001-create-replay-api'
import { addParses } from './migrations/0002-add-parses'
import { addClientRequestLimits } from './migrations/0003-add-client-request-limits'

const migrations = [createReplayApi, addParses, addClientRequestLimits] as const

export const replayApiModule = {
  name: 'replay-api' as const,
  dependsOn: ['replays'],
  migrations,
  routes: createReplayApiProcedures,
  publicApi: replayApiSection,
} satisfies BrawltomeModule

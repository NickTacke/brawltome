import type { BrawltomeModule } from '@brawltome/foundation'
import { createReplayApiProcedures } from './api/procedures'
import { createReplayApi } from './migrations/0001-create-replay-api'
import { addParses } from './migrations/0002-add-parses'

const migrations = [createReplayApi, addParses] as const

export const replayApiModule = {
  name: 'replay-api' as const,
  dependsOn: ['replays'],
  migrations,
  routes: createReplayApiProcedures,
} satisfies BrawltomeModule

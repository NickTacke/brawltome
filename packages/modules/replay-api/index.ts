import type { BrawltomeModule } from '@brawltome/foundation'
import { createReplayApi } from './migrations/0001-create-replay-api'

const migrations = [createReplayApi] as const

export const replayApiModule = {
  name: 'replay-api' as const,
  dependsOn: [],
  migrations,
} satisfies BrawltomeModule

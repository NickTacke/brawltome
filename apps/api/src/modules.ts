import { accountsModule } from '@brawltome/accounts'
import { analyticsModule } from '@brawltome/analytics'
import { apiKeysModule } from '@brawltome/api-keys'
import { clanModule } from '@brawltome/clan'
import type { DiscoveryRuntime } from '@brawltome/discovery'
import { discoveryModule } from '@brawltome/discovery'
import { esportsModule } from '@brawltome/esports'
import type { BrawltomeModule } from '@brawltome/foundation'
import type { PlayerRuntime } from '@brawltome/player'
import { playerModule } from '@brawltome/player'
import { queueModule } from '@brawltome/queue'
import { rankingModule } from '@brawltome/ranking'
import type { ReplayApiRuntime } from '@brawltome/replay-api'
import { replayApiModule } from '@brawltome/replay-api'
import type { ReplaysRuntime } from '@brawltome/replays'
import { replaysModule } from '@brawltome/replays'
import { requestAdmissionModule } from '@brawltome/request-admission'
import { statisticsModule } from '@brawltome/statistics'

// a const tuple, so the oRPC router keeps the type of each module's procedures
export const apiModules = [
  accountsModule,
  queueModule,
  requestAdmissionModule,
  playerModule,
  clanModule,
  discoveryModule,
  esportsModule,
  rankingModule,
  statisticsModule,
  replaysModule,
  apiKeysModule,
  replayApiModule,
  analyticsModule,
] as const satisfies readonly BrawltomeModule[]

// the runtime the served modules ask for; a module with its own part adds it here
export type ApiRuntime = DiscoveryRuntime & PlayerRuntime & ReplaysRuntime & ReplayApiRuntime

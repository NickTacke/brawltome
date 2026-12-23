import { accountsModule } from '@brawltome/accounts'
import { apiKeysModule } from '@brawltome/api-keys'
import { clanModule } from '@brawltome/clan'
import { discoveryModule } from '@brawltome/discovery'
import { esportsModule } from '@brawltome/esports'
import type { BrawltomeModule } from '@brawltome/foundation'
import { playerModule } from '@brawltome/player'
import { queueModule } from '@brawltome/queue'
import { rankingModule } from '@brawltome/ranking'
import { requestAdmissionModule } from '@brawltome/request-admission'
import { statisticsModule } from '@brawltome/statistics'

export const workerModules: readonly BrawltomeModule[] = [
  accountsModule,
  queueModule,
  requestAdmissionModule,
  apiKeysModule,
  playerModule,
  clanModule,
  discoveryModule,
  esportsModule,
  rankingModule,
  statisticsModule,
]

import { accountsModule } from '@brawltome/accounts'
import { analyticsModule } from '@brawltome/analytics'
import { apiKeysModule } from '@brawltome/api-keys'
import { clanModule } from '@brawltome/clan'
import { desktopSignInModule } from '@brawltome/desktop-sign-in'
import { discoveryModule } from '@brawltome/discovery'
import { esportsModule } from '@brawltome/esports'
import type { BrawltomeModule } from '@brawltome/foundation'
import { playerModule } from '@brawltome/player'
import { queueModule } from '@brawltome/queue'
import { rankingModule } from '@brawltome/ranking'
import { replaysModule } from '@brawltome/replays'
import { requestAdmissionModule } from '@brawltome/request-admission'
import { statisticsModule } from '@brawltome/statistics'
import { legacyV2Module } from './legacy-v2'
import { replayAnalysisModule } from './replay-analysis'

// every module whose schema the database holds, whichever process loads it
export const migrationModules: readonly BrawltomeModule[] = [
  accountsModule,
  queueModule,
  requestAdmissionModule,
  playerModule,
  clanModule,
  discoveryModule,
  esportsModule,
  rankingModule,
  statisticsModule,
  replayAnalysisModule,
  replaysModule,
  apiKeysModule,
  desktopSignInModule,
  analyticsModule,
  legacyV2Module,
]

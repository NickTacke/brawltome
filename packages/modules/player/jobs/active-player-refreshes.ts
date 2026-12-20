import type { Database } from '@brawltome/foundation'
import { countActive } from '@brawltome/queue'

const playerRefreshKind = 'interactive-player-refresh'

// of every cohort and assignment, waiting, queued or running
export function activeBackgroundPlayerRefreshes(database: Database): Promise<number> {
  return countActive(database, { kind: playerRefreshKind, workClass: 'primary-monitoring', payloadEquals: {} })
}

// asked for by a visitor, the overlay or Discord, waiting, queued or running
export function activeInteractivePlayerRefreshes(database: Database): Promise<number> {
  return countActive(database, { kind: playerRefreshKind, workClass: 'interactive', payloadEquals: {} })
}

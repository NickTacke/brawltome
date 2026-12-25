import type { Database } from '@brawltome/foundation'
import { countActive } from '@brawltome/queue'
import { interactivePlayerRefreshContract } from './interactive-player-refresh-contract'

// of every cohort and assignment, waiting, queued or running
export function activeBackgroundPlayerRefreshes(database: Database): Promise<number> {
  return countActive(database, {
    kind: interactivePlayerRefreshContract.kind,
    workClass: 'primary-monitoring',
    payloadEquals: {},
  })
}

// asked for by a visitor, the overlay or Discord, waiting, queued or running
export function activeInteractivePlayerRefreshes(database: Database): Promise<number> {
  return countActive(database, {
    kind: interactivePlayerRefreshContract.kind,
    workClass: 'interactive',
    payloadEquals: {},
  })
}

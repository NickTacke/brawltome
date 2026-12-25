import { randomUUID } from 'node:crypto'
import type { Database } from '@brawltome/foundation'
import { acceptOperation, interactiveRefreshMaxAttempts } from '@brawltome/queue'
import { activeBackgroundPlayerRefreshes, activeInteractivePlayerRefreshes } from './active-player-refreshes'
import { interactivePlayerRefreshContract, rankedCoverageCohort } from './interactive-player-refresh-contract'
import type { FreshnessAttempt } from './recent-refresh-attempts'
import { recentRefreshAttempts } from './recent-refresh-attempts'

const rankedCoverageSource = 'ranked-coverage'

// false when the player already has an active refresh: the active-resource index allows one at a time
export async function enqueueRankedCoverageRefresh(database: Database, brawlhallaId: number): Promise<boolean> {
  const accepted = await acceptOperation(database, {
    job: interactivePlayerRefreshContract,
    dedupeKey: `coverage:${brawlhallaId}`,
    operationKey: `coverage:${brawlhallaId}:${randomUUID()}`,
    resourceKey: `player:${brawlhallaId}`,
    workClass: 'primary-monitoring',
    payload: { cohort: rankedCoverageCohort, brawlhallaId, staleSections: ['ranked'] },
    provenance: { source: rankedCoverageSource },
    maxAttempts: interactiveRefreshMaxAttempts,
  })

  return accepted.outcome === 'accepted'
}

// the coverage planner's own last refresh for each player and its last dead-lettered one
export function recentRankedCoverageAttempts(
  database: Database,
  input: { windowDays: number },
): Promise<FreshnessAttempt[]> {
  return recentRefreshAttempts(database, { source: rankedCoverageSource, windowDays: input.windowDays })
}

export function createRankedCoverageRefreshes(database: Database) {
  return {
    activeBackgroundPlayerRefreshes: () => activeBackgroundPlayerRefreshes(database),

    activeInteractivePlayerRefreshes: () => activeInteractivePlayerRefreshes(database),

    enqueueRankedCoverageRefresh: (brawlhallaId: number) => enqueueRankedCoverageRefresh(database, brawlhallaId),

    recentRankedCoverageAttempts: (input: { windowDays: number }) => recentRankedCoverageAttempts(database, input),
  }
}

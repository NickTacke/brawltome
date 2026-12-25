import { randomUUID } from 'node:crypto'
import type { Database } from '@brawltome/foundation'
import { acceptOperation, interactiveRefreshMaxAttempts, readAttemptHistory } from '@brawltome/queue'
import { activeBackgroundPlayerRefreshes } from './active-player-refreshes'
import { interactivePlayerRefreshContract, recentlyViewedCohort } from './interactive-player-refresh-contract'
import type { FreshnessAttempt } from './recent-refresh-attempts'
import { recentRefreshAttempts } from './recent-refresh-attempts'

const freshnessPlannerSource = 'freshness-planner'
// overlay lookups and requests that were rate limited or abandoned are not someone reading the profile
const demandSources = ['interactive-api', 'discord']
const demandExcludedErrorCodes = ['actor_rate_limited', 'admission_reservation_expired']

// days within the window on which a player's profile was refreshed on request: demand the view counter cannot see
// (Discord lookups, views before the counter existed)
export type RefreshRequestDemand = { brawlhallaId: number; viewDays: number }

// a player with any active refresh, a visitor's included, is skipped: the active-resource index allows one at a time
export async function enqueueRecentlyViewedRefreshes(
  database: Database,
  brawlhallaIds: readonly number[],
): Promise<number[]> {
  const enqueued: number[] = []

  for (const brawlhallaId of brawlhallaIds) {
    const accepted = await acceptOperation(database, {
      job: interactivePlayerRefreshContract,
      dedupeKey: `freshness:${brawlhallaId}`,
      operationKey: `freshness:${brawlhallaId}:${randomUUID()}`,
      resourceKey: `player:${brawlhallaId}`,
      workClass: 'primary-monitoring',
      payload: { cohort: recentlyViewedCohort, brawlhallaId, staleSections: ['ranked', 'stats'] },
      provenance: { source: freshnessPlannerSource },
      maxAttempts: interactiveRefreshMaxAttempts,
    })

    if (accepted.outcome === 'accepted') {
      enqueued.push(brawlhallaId)
    }
  }

  return enqueued
}

export async function refreshRequestDemand(
  database: Database,
  input: { windowDays: number },
): Promise<RefreshRequestDemand[]> {
  const history = await readAttemptHistory(database, {
    kind: interactivePlayerRefreshContract.kind,
    groupByPayloadField: 'brawlhallaId',
    windowDays: input.windowDays,
    workClass: 'interactive',
    provenanceSources: demandSources,
    excludedErrorCodes: demandExcludedErrorCodes,
  })

  return history.map((row) => ({ brawlhallaId: Number(row.payloadValue), viewDays: row.createdDays }))
}

export function recentFreshnessAttempts(
  database: Database,
  input: { windowDays: number },
): Promise<FreshnessAttempt[]> {
  return recentRefreshAttempts(database, { source: freshnessPlannerSource, windowDays: input.windowDays })
}

export function createRecentlyViewedRefreshes(database: Database) {
  return {
    activeBackgroundPlayerRefreshes: () => activeBackgroundPlayerRefreshes(database),

    enqueueRecentlyViewedRefreshes: (brawlhallaIds: readonly number[]) =>
      enqueueRecentlyViewedRefreshes(database, brawlhallaIds),

    refreshRequestDemand: (input: { windowDays: number }) => refreshRequestDemand(database, input),

    recentFreshnessAttempts: (input: { windowDays: number }) => recentFreshnessAttempts(database, input),
  }
}

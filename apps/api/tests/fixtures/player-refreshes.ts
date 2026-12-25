import { randomUUID } from 'node:crypto'
import type { Database } from '@brawltome/foundation'
import { createPlayerRefreshReservations } from '@brawltome/player'
import type { Lease } from '@brawltome/queue'

type PlayerRefreshSection = 'ranked' | 'stats'

// an admitted refresh of the player, ready for a worker to claim; answers its operation id
export async function queuePlayerRefresh(
  database: Database,
  brawlhallaId: number,
  staleSections: PlayerRefreshSection[],
): Promise<string> {
  const refreshes = createPlayerRefreshReservations(database)

  const reserved = await refreshes.reserveInteractivePlayerRefresh({
    dedupeKey: `player-refresh:${randomUUID()}`,
    operationKey: `player-refresh:${randomUUID()}`,
    brawlhallaId,
    staleSections,
    provenance: { source: 'integration-test' },
    reservationTtlSeconds: 30,
  })

  if (reserved.outcome !== 'reserved') {
    throw new Error(`reserve a refresh of player ${brawlhallaId}: got ${reserved.outcome}`)
  }

  const activated = await refreshes.activateInteractivePlayerRefresh(reserved.operationId, reserved.reservationToken)

  if (activated !== 'transitioned') {
    throw new Error(`activate the refresh of player ${brawlhallaId}: got ${activated}`)
  }

  return reserved.operationId
}

// what a section write needs of its lease, the way the refresh job hands it over
export function sectionEffect<Section extends PlayerRefreshSection>(lease: Lease<unknown>, section: Section) {
  return {
    operationId: lease.operationId,
    effectOperationId: lease.effectOperationId,
    leaseOwner: lease.leaseOwner,
    leaseToken: lease.leaseToken,
    effectCreatedAt: lease.effectCreatedAt,
    section,
  }
}

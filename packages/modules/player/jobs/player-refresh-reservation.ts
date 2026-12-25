import type { Database } from '@brawltome/foundation'
import type { OperationProvenance } from '@brawltome/queue'
import {
  activateAdmitted,
  activateReserved,
  interactiveRefreshMaxAttempts,
  rejectExpired,
  rejectReserved,
  reserveForAdmission,
} from '@brawltome/queue'
import type { PlayerRefreshSection } from './interactive-player-refresh-contract'
import { interactivePlayerRefreshContract } from './interactive-player-refresh-contract'
import { findActiveRefreshForVisitor, takeOverPlayerRefresh } from './visitor-refresh-takeover'

const playerRefreshKinds = [interactivePlayerRefreshContract.kind]

export type InteractivePlayerRefreshReservation = {
  dedupeKey: string
  operationKey: string
  brawlhallaId: number
  staleSections: Array<'ranked' | 'stats'>
  provenance: OperationProvenance
  reservationTtlSeconds: number
}

export function createPlayerRefreshReservations(database: Database) {
  return {
    // with how a visitor needing these sections deals with it, so one read answers both
    findActiveInteractivePlayerRefresh: (
      dedupeKey: string,
      brawlhallaId: number,
      staleSections: readonly PlayerRefreshSection[],
    ) => findActiveRefreshForVisitor(database, { dedupeKey, brawlhallaId, staleSections }),

    takeOverPlayerRefresh: (brawlhallaId: number, staleSections: readonly PlayerRefreshSection[]) =>
      takeOverPlayerRefresh(database, { brawlhallaId, staleSections }),

    // a refresh already holding the player comes back as already-active; the caller takes it over once admitted
    reserveInteractivePlayerRefresh: (input: InteractivePlayerRefreshReservation) =>
      reserveForAdmission(database, {
        job: interactivePlayerRefreshContract,
        dedupeKey: input.dedupeKey,
        operationKey: input.operationKey,
        resourceKey: `player:${input.brawlhallaId}`,
        workClass: 'interactive',
        payload: { brawlhallaId: input.brawlhallaId, staleSections: input.staleSections },
        provenance: input.provenance,
        maxAttempts: interactiveRefreshMaxAttempts,
        reservationTtlSeconds: input.reservationTtlSeconds,
      }),

    activateInteractivePlayerRefresh: (operationId: string, reservationToken: string) =>
      activateReserved(database, { operationId, reservationToken, kinds: playerRefreshKinds }),

    activateAdmittedInteractivePlayerRefresh: (operationId: string) =>
      activateAdmitted(database, { operationId, kinds: playerRefreshKinds }),

    rejectInteractivePlayerRefresh: (operationId: string, reservationToken: string, reason: string) =>
      rejectReserved(database, {
        operationId,
        reservationToken,
        reason,
        message: 'Interactive refresh admission rejected',
        kinds: playerRefreshKinds,
      }),

    rejectExpiredInteractivePlayerRefresh: (operationId: string) =>
      rejectExpired(database, { operationId, kinds: playerRefreshKinds }),
  }
}

export type PlayerRefreshReservations = ReturnType<typeof createPlayerRefreshReservations>

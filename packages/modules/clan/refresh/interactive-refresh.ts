import type { RefreshOutcomeContract } from '@brawltome/contracts'
import type { OperationProvenance } from '@brawltome/queue'
import type { ClanRefreshSection } from '../domain/refresh-section'
import type { ClanRefreshReservations } from '../jobs/clan-refresh-reservation'

const temporarilyUnavailable = {
  outcome: 'temporarilyUnavailable' as const,
  retry: { kind: 'after' as const, afterSeconds: 30 },
}

export type ClanRequesterAdmission = { outcome: 'admitted' } | { outcome: 'rate-limited'; retryAfterSeconds: number }

// admit charges the requester once per reservation key
export type ClanRequester = { admit(reservationKey: string): Promise<ClanRequesterAdmission> }

export type ClanRequesterResolution = ClanRequester | { refusal: RefreshOutcomeContract }

export type InteractiveClanRefreshRequest = {
  clanId: number
  dedupeKey: string
  staleSections: ClanRefreshSection[]
  provenance: OperationProvenance
  reservations: ClanRefreshReservations
  // whether a requester was already charged under this reservation key
  hasAdmission(reservationKey: string): Promise<boolean>
  resolveRequester: () => Promise<ClanRequesterResolution> | ClanRequesterResolution
  onError?: (error: unknown) => void
}

type ActiveClanRefresh = NonNullable<Awaited<ReturnType<ClanRefreshReservations['findActiveClanRefresh']>>>

function poll(operationId: string): RefreshOutcomeContract {
  return { outcome: 'alreadyRefreshing', operationId, retry: { kind: 'poll', afterSeconds: 2 } }
}

// false only for an expired reservation nobody was charged for: reserving again expires it and makes a new one.
// an expired one the requester was charged for never got activated, because its request died in between, so it is
// activated here. a live one is left alone: its request may still be activating it
async function isStillActive(request: InteractiveClanRefreshRequest, active: ActiveClanRefresh): Promise<boolean> {
  if (!active.awaitingAdmission) {
    return true
  }

  if (!active.reservationExpired) {
    return true
  }

  if (!(await request.hasAdmission(active.operationId))) {
    return false
  }

  // lease-lost only means it already left awaiting admission
  await request.reservations.activateAdmittedClanRefresh(active.operationId)

  return true
}

async function reserveOwnRefresh(
  request: InteractiveClanRefreshRequest,
  requester: ClanRequester,
): Promise<RefreshOutcomeContract> {
  const reservations = request.reservations

  const reserved = await reservations.reserveClanRefresh({
    dedupeKey: request.dedupeKey,
    operationKey: request.dedupeKey,
    clanId: request.clanId,
    staleSections: request.staleSections,
    provenance: request.provenance,
    reservationTtlSeconds: 30,
  })

  if (reserved.outcome === 'already-active') {
    return poll(reserved.operationId)
  }

  const admission = await requester.admit(reserved.operationId)

  if (admission.outcome === 'rate-limited') {
    await reservations.rejectClanRefresh(reserved.operationId, reserved.reservationToken, 'actor_rate_limited')

    return { outcome: 'rateLimited', retry: { kind: 'after', afterSeconds: admission.retryAfterSeconds } }
  }

  const activated = await reservations.activateClanRefresh(reserved.operationId, reserved.reservationToken)

  if (activated === 'lease-lost') {
    return temporarilyUnavailable
  }

  return { outcome: 'accepted', operationId: reserved.operationId, retry: { kind: 'poll', afterSeconds: 2 } }
}

// a requester waits on a refresh with the same key that is still running or being admitted. otherwise they pass
// verification and admission, and their own refresh is reserved and activated
export async function requestInteractiveClanRefresh(
  request: InteractiveClanRefreshRequest,
): Promise<RefreshOutcomeContract> {
  try {
    const active = await request.reservations.findActiveClanRefresh(request.dedupeKey)

    if (active && (await isStillActive(request, active))) {
      return poll(active.operationId)
    }

    const requester = await request.resolveRequester()

    if ('refusal' in requester) {
      return requester.refusal
    }

    return await reserveOwnRefresh(request, requester)
  } catch (error) {
    request.onError?.(error)

    return temporarilyUnavailable
  }
}

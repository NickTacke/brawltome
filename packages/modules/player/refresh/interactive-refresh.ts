import type { RefreshOutcomeContract } from '@brawltome/contracts'
import type { PlayerRefreshReservations } from '../jobs/player-refresh-reservation'

const temporarilyUnavailable = {
  outcome: 'temporarilyUnavailable' as const,
  retry: { kind: 'after' as const, afterSeconds: 30 },
}

// another refresh of the player is running, or being admitted, without one of the sections asked for
const otherRefreshRunning = {
  outcome: 'temporarilyUnavailable' as const,
  retry: { kind: 'after' as const, afterSeconds: 2 },
}

export type RequesterAdmission = { outcome: 'admitted' } | { outcome: 'rate-limited'; retryAfterSeconds: number }

// admit charges the requester once per reservation key
export type AdmittableRequester = { admit(reservationKey: string): Promise<RequesterAdmission> }

export type RequesterResolution = AdmittableRequester | { refusal: RefreshOutcomeContract }

export interface InteractivePlayerRefreshRequest {
  brawlhallaId: number
  dedupeKey: string
  staleSections: Array<'ranked' | 'stats'>
  provenance: { source: string; requestedBy?: string }
  playerRefreshReservations: PlayerRefreshReservations
  // whether a requester was already charged under this reservation key
  hasAdmission(reservationKey: string): Promise<boolean>
  resolveRequester: () => Promise<RequesterResolution> | RequesterResolution
  onError?: (error: unknown) => void
}

type ActivePlayerRefresh = NonNullable<
  Awaited<ReturnType<PlayerRefreshReservations['findActiveInteractivePlayerRefresh']>>
>

function poll(operationId: string): RefreshOutcomeContract {
  return {
    outcome: 'alreadyRefreshing',
    operationId,
    retry: { kind: 'poll', afterSeconds: 2 },
  }
}

function rateLimited(retryAfterSeconds: number): RefreshOutcomeContract {
  return { outcome: 'rateLimited', retry: { kind: 'after', afterSeconds: retryAfterSeconds } }
}

// false only for an expired reservation nobody was charged for: it's rejected, so this request can make its own.
// an expired one the requester was charged for never got activated, because its request died in between, so it is
// activated here. a live one is left alone: its request may still be activating it
async function isStillActive(request: InteractivePlayerRefreshRequest, active: ActivePlayerRefresh): Promise<boolean> {
  const reservations = request.playerRefreshReservations

  if (!active.awaitingAdmission) {
    return true
  }

  if (!active.reservationExpired) {
    return true
  }

  if (await request.hasAdmission(active.operationId)) {
    // lease-lost only means it already left awaiting admission
    await reservations.activateAdmittedInteractivePlayerRefresh(active.operationId)

    return true
  }

  await reservations.rejectExpiredInteractivePlayerRefresh(active.operationId)

  return false
}

function findActive(request: InteractivePlayerRefreshRequest) {
  return request.playerRefreshReservations.findActiveInteractivePlayerRefresh(
    request.dedupeKey,
    request.brawlhallaId,
    request.staleSections,
  )
}

// a refresh that covers the visitor, or one they can't change yet, is answered as it is: that needs no verification
function answerAsItIs(active: ActivePlayerRefresh): RefreshOutcomeContract | null {
  if (active.fit === 'attach') {
    return poll(active.operationId)
  }

  if (active.fit === 'ask-again') {
    return otherRefreshRunning
  }

  return null
}

async function answerWithoutChange(request: InteractivePlayerRefreshRequest): Promise<RefreshOutcomeContract | null> {
  const active = await findActive(request)

  if (!active || !(await isStillActive(request, active))) {
    return null
  }

  return answerAsItIs(active)
}

// a queued refresh missing the visitor's sections becomes theirs, so they're admitted as if it were their own
async function takeOver(
  request: InteractivePlayerRefreshRequest,
  requester: AdmittableRequester,
): Promise<RefreshOutcomeContract> {
  const active = await findActive(request)

  // it ended in between, so asking again reserves a refresh of the visitor's own
  if (!active) {
    return otherRefreshRunning
  }

  const unchanged = answerAsItIs(active)

  if (unchanged) {
    return unchanged
  }

  const reservationKey = `${request.dedupeKey}:takeover:${active.operationId}`
  const admission = await requester.admit(reservationKey)

  if (admission.outcome === 'rate-limited') {
    return rateLimited(admission.retryAfterSeconds)
  }

  const takeover = await request.playerRefreshReservations.takeOverPlayerRefresh(
    request.brawlhallaId,
    request.staleSections,
  )

  if (takeover.outcome !== 'attached') {
    return otherRefreshRunning
  }

  return poll(takeover.operationId)
}

async function reserveOwnRefresh(
  request: InteractivePlayerRefreshRequest,
  requester: AdmittableRequester,
): Promise<RefreshOutcomeContract> {
  const reservations = request.playerRefreshReservations

  const reserved = await reservations.reserveInteractivePlayerRefresh({
    dedupeKey: request.dedupeKey,
    operationKey: request.dedupeKey,
    brawlhallaId: request.brawlhallaId,
    staleSections: request.staleSections,
    provenance: request.provenance,
    reservationTtlSeconds: 30,
  })

  if (reserved.outcome === 'already-active') {
    return takeOver(request, requester)
  }

  const admission = await requester.admit(reserved.operationId)

  if (admission.outcome === 'rate-limited') {
    await reservations.rejectInteractivePlayerRefresh(
      reserved.operationId,
      reserved.reservationToken,
      'actor_rate_limited',
    )

    return rateLimited(admission.retryAfterSeconds)
  }

  const activated = await reservations.activateInteractivePlayerRefresh(reserved.operationId, reserved.reservationToken)

  if (activated === 'lease-lost') {
    return temporarilyUnavailable
  }

  return { outcome: 'accepted', operationId: reserved.operationId, retry: { kind: 'poll', afterSeconds: 2 } }
}

// a visitor waits on a refresh already holding the player when it covers their sections. a queued one that doesn't is
// taken over once they pass verification and admission; one that is running or being admitted for someone else has them
// ask again shortly
export async function requestInteractivePlayerRefresh(
  request: InteractivePlayerRefreshRequest,
): Promise<RefreshOutcomeContract> {
  try {
    const unchanged = await answerWithoutChange(request)

    if (unchanged) {
      return unchanged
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

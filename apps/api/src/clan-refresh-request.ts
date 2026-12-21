import type { ClanQueries, ClanRefreshReservations, ClanRequesterResolution } from '@brawltome/clan'
import { planClanRefresh, requestInteractiveClanRefresh, toClanProfileContract } from '@brawltome/clan'
import type { ClanRefreshInputContract, ClanRefreshResponseContract } from '@brawltome/contracts'
import type { PlayerRefreshContext } from './player-refresh-request'
import { admittableRequester } from './refresh-requester'

export type ClanRefreshContext = Pick<
  PlayerRefreshContext,
  'telemetry' | 'requestAdmission' | 'refreshTrust' | 'verifyRefreshChallenge' | 'clientIp'
> & {
  // the refresh still reads through the old closure until the refresh queue is replaced
  clanRepo: ClanQueries
  clanRefreshReservations: ClanRefreshReservations
}

const unavailable = { outcome: 'temporarilyUnavailable' as const, retry: { kind: 'after' as const, afterSeconds: 30 } }
const verificationRequired = { outcome: 'verificationRequired' as const, retry: { kind: 'verify' as const } }

function recordTelemetry(record: () => void): void {
  try {
    record()
  } catch {
    return
  }
}

export async function requestClanRefresh(
  ctx: ClanRefreshContext,
  input: ClanRefreshInputContract,
  discordUserId?: string,
  now = Date.now(),
): Promise<ClanRefreshResponseContract> {
  const response = await resolveClanRefresh(ctx, input, discordUserId, now)

  recordTelemetry(() =>
    ctx.telemetry.metrics.add('refresh_requests_total', 1, {
      kind: 'clan',
      outcome: response.refresh.outcome,
      source: discordUserId ? 'discord' : 'interactive-api',
    }),
  )

  return response
}

async function resolveRequester(
  ctx: ClanRefreshContext,
  input: ClanRefreshInputContract,
  discordUserId?: string,
): Promise<ClanRequesterResolution> {
  if (discordUserId) {
    return admittableRequester(ctx.requestAdmission, { kind: 'discord', discordUserId })
  }

  if (!ctx.refreshTrust.trusted) {
    if (!input.turnstileToken) {
      return { refusal: verificationRequired }
    }

    const verification = await ctx.verifyRefreshChallenge(input.turnstileToken, ctx.clientIp)

    if (verification === 'unavailable') {
      return { refusal: unavailable }
    }

    if (verification === 'invalid') {
      return { refusal: verificationRequired }
    }

    ctx.refreshTrust.grant()
  }

  return admittableRequester(ctx.requestAdmission, { kind: 'verified-anonymous', ip: ctx.clientIp })
}

async function resolveClanRefresh(
  ctx: ClanRefreshContext,
  input: ClanRefreshInputContract,
  discordUserId: string | undefined,
  now: number,
): Promise<ClanRefreshResponseContract> {
  // one read, so the staleness check and the returned clan come from the same commit
  const stored = await ctx.clanRepo.getById(input.id)
  const clan = stored ? toClanProfileContract(stored) : null
  const plan = planClanRefresh(input.id, stored, now)

  if (!plan) {
    return { clan, refresh: { outcome: 'notNeeded', retry: { kind: 'none' } } }
  }

  const refresh = await requestInteractiveClanRefresh({
    clanId: input.id,
    dedupeKey: plan.dedupeKey,
    staleSections: plan.staleSections,
    provenance: { source: discordUserId ? 'discord' : 'interactive-api', requestedBy: discordUserId },
    reservations: ctx.clanRefreshReservations,
    hasAdmission: (reservationKey) => ctx.requestAdmission.hasActorReservation(reservationKey),
    resolveRequester: () => resolveRequester(ctx, input, discordUserId),
    onError: (error) =>
      recordTelemetry(() => ctx.telemetry.logger.error('refresh.request.failed', error, { kind: 'clan-refresh' })),
  })

  if (refresh.outcome === 'accepted') {
    recordTelemetry(() =>
      ctx.telemetry.logger.info('refresh.operation.accepted', {
        operationId: refresh.operationId,
        kind: 'clan-refresh',
      }),
    )
  }

  return { clan, refresh }
}

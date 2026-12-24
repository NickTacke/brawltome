import type { ClanQueries, ClanRefreshReservations } from '@brawltome/clan'
import { planClanRefresh, requestInteractiveClanRefresh, toClanProfileContract } from '@brawltome/clan'
import type { ClanRefreshInputContract, ClanRefreshResponseContract } from '@brawltome/contracts'
import type { Telemetry } from '@brawltome/telemetry'
import type { RefreshVisitor } from './refresh-requester'
import { resolveRequester } from './refresh-requester'

export type ClanRefreshContext = RefreshVisitor & {
  telemetry: Telemetry
  // the refresh still reads through the old closure until the refresh queue is replaced
  clanRepo: ClanQueries
  clanRefreshReservations: ClanRefreshReservations
}

export async function requestClanRefresh(
  ctx: ClanRefreshContext,
  input: ClanRefreshInputContract,
  discordUserId?: string,
  now = Date.now(),
): Promise<ClanRefreshResponseContract> {
  const response = await resolveClanRefresh(ctx, input, discordUserId, now)

  ctx.telemetry.metrics.add('refresh_requests_total', 1, {
    kind: 'clan',
    outcome: response.refresh.outcome,
    source: discordUserId ? 'discord' : 'interactive-api',
  })

  return response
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
    resolveRequester: () => resolveRequester(ctx, input.turnstileToken, discordUserId),
    onError: (error) => ctx.telemetry.logger.error('refresh.request.failed', error, { kind: 'clan-refresh' }),
  })

  if (refresh.outcome === 'accepted') {
    ctx.telemetry.logger.info('refresh.operation.accepted', {
      operationId: refresh.operationId,
      kind: 'clan-refresh',
    })
  }

  return { clan, refresh }
}

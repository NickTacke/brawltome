import type { PlayerRefreshInputContract, PlayerRefreshResponseContract } from '@brawltome/contracts'
import type {
  CareerPlayerQueries,
  PlayerReferenceQueries,
  PlayerRefreshReservations,
  RankedPlayerQueries,
} from '@brawltome/player'
import { planPlayerRefresh, requestInteractivePlayerRefresh } from '@brawltome/player'
import type { Telemetry } from '@brawltome/telemetry'
import type { RefreshVisitor } from './refresh-requester'
import { resolveRequester } from './refresh-requester'

export type PlayerRefreshContext = RefreshVisitor & {
  telemetry: Telemetry
  playerReferenceQueries: PlayerReferenceQueries
  rankedPlayerQueries: RankedPlayerQueries
  careerPlayerQueries: CareerPlayerQueries
  playerRefreshReservations: PlayerRefreshReservations
}

export async function requestPlayerRefresh(
  ctx: PlayerRefreshContext,
  input: PlayerRefreshInputContract,
  discordUserId?: string,
  now = Date.now(),
): Promise<PlayerRefreshResponseContract> {
  const response = await resolvePlayerRefresh(ctx, input, discordUserId, now)

  ctx.telemetry.metrics.add('refresh_requests_total', 1, {
    kind: 'player',
    outcome: response.refresh.outcome,
    source: discordUserId ? 'discord' : 'interactive-api',
  })

  return response
}

async function resolvePlayerRefresh(
  ctx: PlayerRefreshContext,
  input: PlayerRefreshInputContract,
  discordUserId: string | undefined,
  now: number,
): Promise<PlayerRefreshResponseContract> {
  const [player, ranked, career] = await Promise.all([
    ctx.playerReferenceQueries.byId(input.id),
    ctx.rankedPlayerQueries.byId(input.id),
    ctx.careerPlayerQueries.byId(input.id),
  ])

  const plan = planPlayerRefresh(input.id, { ranked, career }, now)

  if (!plan) {
    return { player, refresh: { outcome: 'notNeeded', retry: { kind: 'none' } } }
  }

  const refresh = await requestInteractivePlayerRefresh({
    brawlhallaId: input.id,
    dedupeKey: plan.dedupeKey,
    staleSections: plan.staleSections,
    provenance: {
      source: discordUserId ? 'discord' : 'interactive-api',
      requestedBy: discordUserId,
    },
    playerRefreshReservations: ctx.playerRefreshReservations,
    hasAdmission: (reservationKey) => ctx.requestAdmission.hasActorReservation(reservationKey),
    resolveRequester: () => resolveRequester(ctx, input.turnstileToken, discordUserId),
    onError: (error) =>
      ctx.telemetry.logger.error('refresh.request.failed', error, { kind: 'interactive-player-refresh' }),
  })

  if (refresh.outcome === 'accepted') {
    ctx.telemetry.logger.info('refresh.operation.accepted', {
      operationId: refresh.operationId,
      kind: 'interactive-player-refresh',
    })
  }

  return { player, refresh }
}

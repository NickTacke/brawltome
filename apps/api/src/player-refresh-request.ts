import type { PlayerRefreshInputContract, PlayerRefreshResponseContract } from '@brawltome/contracts'
import type {
  CareerPlayerQueries,
  PlayerReferenceQueries,
  PlayerRefreshReservations,
  RankedPlayerQueries,
} from '@brawltome/player'
import { planPlayerRefresh, requestInteractivePlayerRefresh } from '@brawltome/player'
import type { ActorAdmission } from '@brawltome/request-admission'
import type { Telemetry } from '@brawltome/telemetry'
import type { TurnstileVerification } from './auth/turnstile'
import { admittableRequester } from './refresh-requester'

export type PlayerRefreshContext = {
  telemetry: Telemetry
  playerReferenceQueries: PlayerReferenceQueries
  rankedPlayerQueries: RankedPlayerQueries
  careerPlayerQueries: CareerPlayerQueries
  playerRefreshReservations: PlayerRefreshReservations
  requestAdmission: ActorAdmission
  // whether the visitor passed the challenge before, and how to remember that they just did
  refreshTrust: { trusted: boolean; grant(): void }
  verifyRefreshChallenge(token: string, remoteIp: string): Promise<TurnstileVerification>
  clientIp: string
}

const temporarilyUnavailable = {
  outcome: 'temporarilyUnavailable' as const,
  retry: { kind: 'after' as const, afterSeconds: 30 },
}

function recordTelemetry(record: () => void): void {
  try {
    record()
  } catch {
    return
  }
}

export async function requestPlayerRefresh(
  ctx: PlayerRefreshContext,
  input: PlayerRefreshInputContract,
  discordUserId?: string,
  now = Date.now(),
): Promise<PlayerRefreshResponseContract> {
  const response = await resolvePlayerRefresh(ctx, input, discordUserId, now)

  recordTelemetry(() =>
    ctx.telemetry.metrics.add('refresh_requests_total', 1, {
      kind: 'player',
      outcome: response.refresh.outcome,
      source: discordUserId ? 'discord' : 'interactive-api',
    }),
  )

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
    resolveRequester: async () => {
      if (discordUserId) {
        return admittableRequester(ctx.requestAdmission, { kind: 'discord', discordUserId })
      }

      if (!ctx.refreshTrust.trusted) {
        if (!input.turnstileToken) {
          return { refusal: { outcome: 'verificationRequired', retry: { kind: 'verify' } } }
        }

        const verification = await ctx.verifyRefreshChallenge(input.turnstileToken, ctx.clientIp)

        if (verification === 'unavailable') {
          return { refusal: temporarilyUnavailable }
        }

        if (verification === 'invalid') {
          return { refusal: { outcome: 'verificationRequired', retry: { kind: 'verify' } } }
        }

        ctx.refreshTrust.grant()
      }

      return admittableRequester(ctx.requestAdmission, { kind: 'verified-anonymous', ip: ctx.clientIp })
    },
    onError: (error) =>
      recordTelemetry(() =>
        ctx.telemetry.logger.error('refresh.request.failed', error, { kind: 'interactive-player-refresh' }),
      ),
  })

  if (refresh.outcome === 'accepted') {
    recordTelemetry(() =>
      ctx.telemetry.logger.info('refresh.operation.accepted', {
        operationId: refresh.operationId,
        kind: 'interactive-player-refresh',
      }),
    )
  }

  return { player, refresh }
}

import type { DesktopRankedLookupContract } from '@brawltome/contracts'
import { desktopRankedLookupInputSchema, parseDesktopRankedLookupOutput } from '@brawltome/contracts'
import type { PlayerReferenceQueries, PlayerRefreshReservations, RankedPlayerQueries } from '@brawltome/player'
import { desktopPlayerRefreshKey, mapPlayerRankedProfile, requestInteractivePlayerRefresh } from '@brawltome/player'
import type { ActorAdmission } from '@brawltome/request-admission'
import { Hono } from 'hono'
import { admittableRequester } from '../refresh-requester'

const maxConcurrentDesktopLookups = 32

const temporarilyUnavailable = {
  outcome: 'temporarilyUnavailable' as const,
  retry: { kind: 'after' as const, afterSeconds: 30 },
}

interface DesktopRankedRouteDependencies {
  playerReferences: Pick<PlayerReferenceQueries, 'byId'>
  rankedPlayers: Pick<RankedPlayerQueries, 'byId'>
  playerRefreshReservations: PlayerRefreshReservations
  requestAdmission: ActorAdmission
}

function clientIp(headers: Headers): string {
  return headers.get('x-client-ip') ?? '0.0.0.0'
}

export function createDesktopRankedRoutes(dependencies: DesktopRankedRouteDependencies): Hono {
  const routes = new Hono()
  let concurrentLookups = 0

  routes.use('/opponent/*', async (context, next) => {
    if (concurrentLookups >= maxConcurrentDesktopLookups) {
      return context.json({ error: 'too_many_concurrent_lookups' }, 429)
    }

    concurrentLookups++
    try {
      await next()
    } finally {
      concurrentLookups--
    }
  })

  routes.get('/opponent/:brawlhallaId', async (context) => {
    const input = desktopRankedLookupInputSchema.safeParse({
      brawlhallaId: Number(context.req.param('brawlhallaId')),
    })

    if (!input.success) {
      return context.json({ error: 'invalid_brawlhalla_id' }, 400)
    }

    const [playerResult, rankedResult] = await Promise.allSettled([
      dependencies.playerReferences.byId(input.data.brawlhallaId),
      dependencies.rankedPlayers.byId(input.data.brawlhallaId),
    ])

    const player = playerResult.status === 'fulfilled' ? playerResult.value : null
    const rankedProfile = rankedResult.status === 'fulfilled' ? rankedResult.value : null
    let ranked: ReturnType<typeof mapPlayerRankedProfile> = null
    let rankedReadFailed = rankedResult.status === 'rejected'

    try {
      ranked = mapPlayerRankedProfile(rankedProfile)
    } catch {
      rankedReadFailed = true
    }

    const fresh = rankedProfile?.freshness === 'fresh'

    const refresh = rankedReadFailed
      ? temporarilyUnavailable
      : fresh
        ? ({ outcome: 'notNeeded', retry: { kind: 'none' } } as const)
        : await requestInteractivePlayerRefresh({
            brawlhallaId: input.data.brawlhallaId,
            dedupeKey: desktopPlayerRefreshKey(input.data.brawlhallaId, rankedProfile?.lastSuccessAt),
            staleSections: ['ranked'],
            provenance: { source: 'desktop-api' },
            playerRefreshReservations: dependencies.playerRefreshReservations,
            hasAdmission: (reservationKey) => dependencies.requestAdmission.hasActorReservation(reservationKey),
            resolveRequester: () =>
              admittableRequester(dependencies.requestAdmission, {
                kind: 'desktop',
                ip: clientIp(context.req.raw.headers),
              }),
          })

    const response: DesktopRankedLookupContract = parseDesktopRankedLookupOutput({
      player,
      ranked,
      refresh,
    })

    return context.json(response)
  })

  return routes
}

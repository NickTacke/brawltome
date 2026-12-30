import type { VisitLimiter } from '@brawltome/analytics'
import type { DesktopLobbyContract, DesktopLobbyInputContract, DesktopValhallansContract } from '@brawltome/contracts'
import { desktopLobbyInputSchema } from '@brawltome/contracts'
import type { Context } from 'hono'
import { Hono } from 'hono'
import { readClientIp } from '../client-ip'
import { answerUnavailable } from '../desktop/answer-unavailable'
import { limitByAddress } from '../desktop/limit-requests'
import { buildLobbyCards } from '../desktop/lobby-cards'
import type { DesktopTelemetry } from '../desktop/observe-request'
import { observeRequest } from '../desktop/observe-request'
import type { LobbyReads, StoredLobby } from '../desktop/read-lobby'
import { readStoredLobby } from '../desktop/read-lobby'
import type { DesktopReplayRouteDependencies } from '../desktop/replay-routes'
import { createDesktopReplayRoutes } from '../desktop/replay-routes'
import { answerInvalidRequest, limitBody, readBody } from '../desktop/request-body'
import type { DesktopRefresher } from '../desktop/request-refresh'
import { opponentRefreshMaxUsageRatio } from '../desktop/request-refresh'
import type { DesktopEnvironment } from '../desktop/require-desktop-version'
import { requireDesktopVersion } from '../desktop/require-desktop-version'
import type { DesktopSignInRouteDependencies } from '../desktop/sign-in-routes'
import { createDesktopSignInRoutes } from '../desktop/sign-in-routes'
import type { StoredPlayer } from '../desktop/stored-player'

// far more than one app loads matches, so only a retry loop or many players behind one address reach it
export const requestsPerMinute = 30

// a full lobby is well under 1 KiB
const maxLobbyBodyBytes = 8 * 1024

export type DesktopV1RouteDependencies = DesktopSignInRouteDependencies &
  DesktopReplayRouteDependencies & {
    lobbyReads: LobbyReads
    readValhallanList(): Promise<DesktopValhallansContract>
    refresher: DesktopRefresher
    limiter: VisitLimiter
  }

// ids of the players whose refresh was requested; none while the V0 budget is closed
async function requestRefreshes(
  refresher: DesktopRefresher,
  players: StoredPlayer[],
  clientIp: string,
): Promise<Set<number>> {
  const stalePlayers = players.filter((player) => player.isStale)

  if (stalePlayers.length === 0) {
    return new Set()
  }

  const isBudgetOpen = await refresher.isBudgetOpen(opponentRefreshMaxUsageRatio)

  if (!isBudgetOpen) {
    return new Set()
  }

  const areRefreshing = await Promise.all(
    stalePlayers.map((player) =>
      refresher.request({ brawlhallaId: player.brawlhallaId, lastSuccessAt: player.lastSuccessAt, clientIp }),
    ),
  )

  const requestedPlayers = stalePlayers.filter((_player, index) => areRefreshing[index])

  return new Set(requestedPlayers.map((player) => player.brawlhallaId))
}

function markRefreshing(lobby: DesktopLobbyContract, refreshingIds: Set<number>): DesktopLobbyContract {
  const cards = lobby.cards.map((card) => {
    const players = card.players.map((player) => ({ ...player, isRefreshing: refreshingIds.has(player.brawlhallaId) }))

    return { ...card, players }
  })

  return { cards }
}

// counts only: the log names no player and no address
function recordLobby(
  telemetry: DesktopTelemetry,
  version: string,
  input: DesktopLobbyInputContract,
  stored: StoredLobby,
  refreshes: number,
): void {
  for (const player of stored.players) {
    telemetry.metrics.add('desktop_lobby_cards_total', 1, { match_type: input.matchType, source: player.source })
  }

  const misses = stored.players.filter((player) => player.source === 'none').length

  telemetry.logger.info('desktop.lobby.answered', {
    version,
    matchType: input.matchType,
    players: stored.players.length,
    misses,
    refreshes,
  })
}

async function answerValhallans(dependencies: DesktopV1RouteDependencies, context: Context<DesktopEnvironment>) {
  try {
    return context.json(await dependencies.readValhallanList())
  } catch (error) {
    dependencies.telemetry.logger.error('desktop.valhallans.failed', error)

    return answerUnavailable(context)
  }
}

async function answerLobby(dependencies: DesktopV1RouteDependencies, context: Context<DesktopEnvironment>) {
  const input = await readBody(context, desktopLobbyInputSchema)

  if (!input) {
    return answerInvalidRequest(context)
  }

  let stored: StoredLobby

  try {
    stored = await readStoredLobby(dependencies.lobbyReads, input)
  } catch (error) {
    dependencies.telemetry.logger.error('desktop.lobby.failed', error)

    return answerUnavailable(context)
  }

  const lobby = buildLobbyCards(input, stored)
  const clientIp = readClientIp(context.req.raw.headers)
  const refreshingIds = await requestRefreshes(dependencies.refresher, stored.players, clientIp)

  recordLobby(dependencies.telemetry, context.get('desktopVersion'), input, stored, refreshingIds.size)

  return context.json(markRefreshing(lobby, refreshingIds))
}

export function createDesktopV1Routes(dependencies: DesktopV1RouteDependencies): Hono<DesktopEnvironment> {
  const routes = new Hono<DesktopEnvironment>()

  const isSupportedVersion = requireDesktopVersion(dependencies.minimumVersion)
  const isWithinLimit = limitByAddress(dependencies.limiter)

  routes.get(
    '/valhallans',
    observeRequest(dependencies.telemetry, 'valhallans'),
    isSupportedVersion,
    isWithinLimit,
    (context) => answerValhallans(dependencies, context),
  )

  routes.post(
    '/lobby',
    observeRequest(dependencies.telemetry, 'lobby'),
    isSupportedVersion,
    isWithinLimit,
    limitBody(maxLobbyBodyBytes),
    (context) => answerLobby(dependencies, context),
  )

  routes.route('/', createDesktopSignInRoutes(dependencies))
  routes.route('/', createDesktopReplayRoutes(dependencies))

  return routes
}

import type { VisitLimiter } from '@brawltome/analytics'
import type { DesktopLobbyContract, DesktopLobbyInputContract, DesktopValhallansContract } from '@brawltome/contracts'
import { desktopLobbyInputSchema } from '@brawltome/contracts'
import type { Telemetry } from '@brawltome/telemetry'
import type { Context, MiddlewareHandler } from 'hono'
import { Hono } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { readClientIp } from '../client-ip'
import type { DesktopVersion } from '../desktop/desktop-version'
import { buildLobbyCards } from '../desktop/lobby-cards'
import type { LobbyReads, StoredLobby } from '../desktop/read-lobby'
import { readStoredLobby } from '../desktop/read-lobby'
import type { DesktopRefresher } from '../desktop/request-refresh'
import { opponentRefreshMaxUsageRatio } from '../desktop/request-refresh'
import type { DesktopVariables } from '../desktop/require-desktop-version'
import { requireDesktopVersion } from '../desktop/require-desktop-version'
import type { StoredPlayer } from '../desktop/stored-player'

// far more than one app loads matches, so only a retry loop or many players behind one address reach it
export const requestsPerMinute = 30

// a full lobby is well under 1 KiB, and without a limit Bun would buffer up to 128 MB before the schema refuses it
const maxLobbyBodyBytes = 8 * 1024

export type DesktopV1RouteDependencies = {
  minimumVersion: DesktopVersion
  lobbyReads: LobbyReads
  readValhallanList(): Promise<DesktopValhallansContract>
  refresher: DesktopRefresher
  limiter: VisitLimiter
  telemetry: Pick<Telemetry, 'metrics' | 'logger'>
}

type DesktopEnvironment = { Variables: DesktopVariables }
type DesktopEndpoint = 'lobby' | 'valhallans'
type RequestOutcome = 'ok' | 'update_required' | 'rate_limited' | 'invalid' | 'failed'

const outcomesByStatus = new Map<number, RequestOutcome>([
  [200, 'ok'],
  [426, 'update_required'],
  [429, 'rate_limited'],
  [400, 'invalid'],
])

function observeRequest(
  telemetry: DesktopV1RouteDependencies['telemetry'],
  endpoint: DesktopEndpoint,
): MiddlewareHandler<DesktopEnvironment> {
  return async (context, next) => {
    const startedMs = performance.now()
    // stays 500 when a later handler throws instead of answering
    let status = 500

    try {
      await next()
      status = context.res.status
    } finally {
      const outcome = outcomesByStatus.get(status) ?? 'failed'

      telemetry.metrics.add('desktop_requests_total', 1, { endpoint, outcome })
      telemetry.metrics.observe('desktop_request_duration_ms', performance.now() - startedMs, { endpoint })
    }
  }
}

function limitByAddress(limiter: VisitLimiter): MiddlewareHandler<DesktopEnvironment> {
  return async (context, next) => {
    const clientIp = readClientIp(context.req.raw.headers)

    if (!limiter.allow(clientIp)) {
      context.header('retry-after', '60')

      return context.json({ error: 'rate_limited' }, 429)
    }

    await next()
  }
}

async function readLobbyInput(context: Context<DesktopEnvironment>): Promise<DesktopLobbyInputContract | null> {
  let body: unknown

  try {
    body = await context.req.json()
  } catch {
    return null
  }

  const checked = desktopLobbyInputSchema.safeParse(body)

  if (!checked.success) {
    return null
  }

  return checked.data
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
  telemetry: DesktopV1RouteDependencies['telemetry'],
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

// a failed read asks the app to come back, never answers with less than there is
function answerUnavailable(context: Context<DesktopEnvironment>) {
  context.header('retry-after', '5')

  return context.json({ error: 'temporarily_unavailable' }, 503)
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
  const input = await readLobbyInput(context)

  if (!input) {
    return context.json({ error: 'invalid_request' }, 400)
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
    bodyLimit({ maxSize: maxLobbyBodyBytes, onError: (context) => context.json({ error: 'invalid_request' }, 400) }),
    (context) => answerLobby(dependencies, context),
  )

  return routes
}

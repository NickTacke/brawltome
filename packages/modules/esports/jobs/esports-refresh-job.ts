import type { ModuleLogger } from '@brawltome/foundation'
import type { JobDefinition } from '@brawltome/queue'
import { defineJob } from '@brawltome/queue'
import { listEventsMissingSets } from '../db/list-events-missing-sets'
import { saveEventSets } from '../db/save-event-sets'
import type { RefreshInput } from '../db/save-refresh'
import { saveRefresh } from '../db/save-refresh'
import type { LegendLookup, StoredPlacement } from '../domain'
import { buildLegendLookup, highlightTournamentIds, shapeEsportsProfile } from '../domain'
import type { BrawltoolsClient, GameMode } from '../source/brawltools-client'
import type { RawMatch, RawPlacement, RawPlayer } from '../source/raw-types'
import { decideBrawltoolsFailure, isBrawltoolsRejected } from './brawltools-failures'
import type { EsportsRefreshPayload } from './esports-refresh-contract'
import { esportsRefreshContract } from './esports-refresh-contract'
import type { EsportsJobDependencies } from './run-esports-job'
import { isFailedRefresh, runEsportsJob } from './run-esports-job'

export type EsportsRefreshJobDependencies = EsportsJobDependencies & {
  // asks for the sets of the player's other events, once the refresh has saved them
  enqueueBackfill(brawlhallaId: number): Promise<void>
}

type LinkedRefresh = RefreshInput & { player: RawPlayer }

const isLinked = (refresh: RefreshInput): refresh is LinkedRefresh => refresh.player !== null

function toStoredPlacement(mode: GameMode, raw: RawPlacement): StoredPlacement {
  const { tournament } = raw

  return {
    mode,
    tournamentId: tournament.id,
    tournamentName: tournament.tournamentName,
    isOfficial: tournament.isOfficial,
    isOnline: tournament.isOnline,
    startTime: new Date(tournament.startTime * 1000),
    placement: raw.placement,
  }
}

function notLinked(brawlhallaId: number, checkedAt: Date): RefreshInput {
  return {
    brawlhallaId,
    link: 'none',
    player: null,
    pr1v1: null,
    pr2v2: null,
    placements: [],
    eventLegends: [],
    checkedAt,
  }
}

// every call is made before anything is saved, so a failed refresh leaves the stored results as they were
async function fetchRefresh(client: BrawltoolsClient, brawlhallaId: number): Promise<RefreshInput> {
  const checkedAt = new Date()
  const player = await client.playerByBrawlhallaId(brawlhallaId)

  if (!player) {
    return notLinked(brawlhallaId, checkedAt)
  }

  const pr1v1 = await client.powerRanking(player.playerId, 1)
  const pr2v2 = await client.powerRanking(player.playerId, 2)
  const placements1v1 = await client.placements(player.playerId, 1)
  const placements2v2 = await client.placements(player.playerId, 2)
  const eventLegends = await client.eventLegends(player.playerId)

  const placements = [
    ...placements1v1.map((raw) => toStoredPlacement(1, raw)),
    ...placements2v2.map((raw) => toStoredPlacement(2, raw)),
  ]

  return { brawlhallaId, link: 'linked', player, pr1v1, pr2v2, placements, eventLegends, checkedAt }
}

// the highlight cards show the legend played, which comes from the sets, so their events are fetched right away;
// sets that are final and stored already are not asked for again
async function fetchHighlightSets(
  dependencies: EsportsRefreshJobDependencies,
  client: BrawltoolsClient,
  refresh: LinkedRefresh,
  legendLookup: LegendLookup,
): Promise<void> {
  const { brawlhallaId, pr1v1, pr2v2, placements } = refresh
  const stored = { pr1v1, pr2v2, placements, setsByTournament: new Map<string, RawMatch[]>() }
  const profile = shapeEsportsProfile(stored, legendLookup)

  if (!profile) {
    return
  }

  const missingEvents = await listEventsMissingSets(dependencies.database, brawlhallaId, new Date())
  const missing = new Set(missingEvents.map((event) => event.tournamentId))
  const highlightIds = highlightTournamentIds(profile, refresh.checkedAt)
  const wanted = highlightIds.filter((tournamentId) => missing.has(tournamentId))

  for (const tournamentId of wanted) {
    const sets = await fetchEventSets(dependencies.logger, client, refresh, tournamentId)

    if (sets) {
      await saveEventSets(dependencies.database, brawlhallaId, tournamentId, sets, new Date())
    }
  }
}

// null when brawltools turns the event down: it would answer the same on every retry, so the event is logged and
// left to the backfill, as the backfill does with an event that won't fetch, and the rest of the refresh goes on
async function fetchEventSets(
  logger: ModuleLogger,
  client: BrawltoolsClient,
  refresh: LinkedRefresh,
  tournamentId: string,
): Promise<RawMatch[] | null> {
  try {
    return await client.matches(refresh.player.playerId, tournamentId)
  } catch (error) {
    if (!isBrawltoolsRejected(error)) {
      throw error
    }

    logger.error('esports.event_sets.rejected', error, { brawlhallaId: refresh.brawlhallaId, tournamentId })

    return null
  }
}

// a backfill that can't be queued is logged, never thrown, so it can't hide why the refresh failed; the next refresh
// asks again
async function requestBackfill(dependencies: EsportsRefreshJobDependencies, brawlhallaId: number): Promise<void> {
  try {
    await dependencies.enqueueBackfill(brawlhallaId)
  } catch (error) {
    dependencies.logger.error('esports.backfill.enqueue_failed', error, { brawlhallaId })
  }
}

async function refreshPlayer(
  dependencies: EsportsRefreshJobDependencies,
  client: BrawltoolsClient,
  brawlhallaId: number,
  legendLookup: LegendLookup,
  leaseLost: AbortSignal,
): Promise<void> {
  const refresh = await fetchRefresh(client, brawlhallaId)

  await saveRefresh(dependencies.database, refresh)

  if (!isLinked(refresh)) {
    return
  }

  // the backfill is asked for even when a highlight event failed, or one broken event would keep the player from
  // ever getting the sets of the rest; after a rate limit this refresh runs again, and after a lost lease another
  // run has the player, so that run asks instead
  try {
    await fetchHighlightSets(dependencies, client, refresh, legendLookup)
  } catch (error) {
    if (isFailedRefresh(error, leaseLost)) {
      await requestBackfill(dependencies, brawlhallaId)
    }

    throw error
  }

  if (!leaseLost.aborted) {
    await requestBackfill(dependencies, brawlhallaId)
  }
}

/**
 * Refreshes one player's esports results from brawltools. A rerun is safe, since saveRefresh replaces what is
 * stored and saveEventSets upserts.
 */
export function createEsportsRefreshJob(
  dependencies: EsportsRefreshJobDependencies,
): JobDefinition<EsportsRefreshPayload> {
  const legendLookup = buildLegendLookup()

  return defineJob<EsportsRefreshPayload>({
    ...esportsRefreshContract,
    failureCode: 'esports_refresh_failed',
    // saveRefresh is not safe for two refreshes of one player at once, so whoever enqueues this kind passes the
    // player as its resource key, which keeps one active per player
    run: (lease, tools) =>
      runEsportsJob(dependencies, lease, tools, (client) =>
        refreshPlayer(dependencies, client, lease.payload.brawlhallaId, legendLookup, tools.signal),
      ),
    decideFailure: decideBrawltoolsFailure,
  })
}

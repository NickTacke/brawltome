import type {
  MatchSummaryContract,
  PlayerCareerProfileContract,
  PlayerContract,
  PlayerEsportsContract,
  PlayerHistoryContract,
  PlayerLegendPlacesContract,
  PlayerRankedProfileContract,
  SeasonStartContract,
} from '@brawltome/contracts'
import {
  mainLegendKey,
  nullablePlayerCareerProfileSchema,
  nullablePlayerRankedProfileSchema,
  playerClanMembershipSchema,
  playerEsportsSchema,
  playerHistorySchema,
  playerLegendPlacesSchema,
} from '@brawltome/contracts'
import type { z } from 'zod'
import type { MatchList } from '../components/matches/matches-model'
import { drawnPart } from '../components/player/history/chart-lines'
import type { RankedLegend } from '../components/player/weapon-stats'
import { ApiAnswerError, readApi } from './api'
import { withBoardRanks } from './board-ranks'
import type { HomeLadders } from './home-ladders'
import { createLaddersByModeLoader, homeLaddersOf } from './home-ladders'
import { readLastSkins } from './last-skins'
import { loadPlayerMatches } from './match-lists'
import { optionalRead, readOptional } from './optional-read'
import { placesStillHeld, rankedLegendsWith } from './ranked-legends'
import { readPlayer } from './read-players'
import { readSeasonStarts } from './season-starts'
import { logFailure } from './telemetry'

type PlayerClanMembership = z.infer<typeof playerClanMembershipSchema>

export type EsportsProfile = NonNullable<PlayerEsportsContract['profile']>

export type PlayerData = {
  brawlhallaId: number
  name: string
  aliases: string[]
  clan: PlayerClanMembership | null
  // the one with the most XP, or the one they play most in ranked while we don't know their career
  bestLegendNameKey: string | null
  // worn last on that legend
  lastSkinId: number | null
  currentSeason: PlayerRankedProfileContract | null
  career: PlayerCareerProfileContract | null
  // null for nearly everyone: only players with trusted esports results have one
  esports: EsportsProfile | null
}

export type PlayerPage = {
  player: PlayerData
  homeLadders: HomeLadders
  // by our newest look at each legend
  rankedLegends: RankedLegend[]
  seasonStarts: SeasonStartContract[]
  // their 2v2 teams and solo queue, a season each
  ladderSeasons: PlayerHistoryContract[]
  // where they stand among the best players of each of their legends
  legendPlaces: PlayerLegendPlacesContract['places']
  // the first page of the ones whose replay somebody uploaded
  matches: MatchList<MatchSummaryContract>
  // one clock for anything that depends on the time, so the server render and hydration can't disagree
  loadedAt: string
}

type RequiredParts = [PlayerContract | null, PlayerRankedProfileContract | null, PlayerCareerProfileContract | null]

// thrown messages reach the page's html, so the detail only goes to the server log
async function readRequiredParts(playerId: number): Promise<RequiredParts> {
  const description = `load player ${playerId}`

  try {
    return await Promise.all([
      readPlayer(playerId, description),
      readApi(`/players/${playerId}/ranked`, nullablePlayerRankedProfileSchema, description),
      readApi(`/players/${playerId}/career`, nullablePlayerCareerProfileSchema, description),
    ])
  } catch (error) {
    logFailure('site.player.load_failed', error)

    throw new Error(`load player ${playerId}: the player could not be read`)
  }
}

function readClan(playerId: number) {
  const read = () =>
    readApi(
      `/players/${playerId}/clan`,
      playerClanMembershipSchema.nullable(),
      `load guild of player ${playerId}`,
      optionalRead,
    )

  return readOptional(read, null)
}

async function readEsports(playerId: number): Promise<EsportsProfile | null> {
  const description = `load esports for player ${playerId}`
  const read = () => readApi(`/players/${playerId}/esports`, playerEsportsSchema, description, optionalRead)
  const esports = await readOptional(read, null)

  return esports?.profile ?? null
}

// the public reads answer 404 for a player we never saw
function isNotFound(error: unknown): boolean {
  return error instanceof ApiAnswerError && error.status === 404
}

// the first season we have 2v2 and solo queue standings of
const firstLadderSeason = 42

// null for a player who was never on a ladder
async function readLadderSeason(
  playerId: number,
  season: number,
  timeoutMs: number,
): Promise<PlayerHistoryContract | null> {
  const description = `load season ${season} of player ${playerId}`
  const path = `/players/${playerId}/history?season=${season}`

  try {
    return drawnPart(await readApi(path, playerHistorySchema, description, { timeoutMs }))
  } catch (error) {
    if (isNotFound(error)) {
      return null
    }

    throw error
  }
}

async function readLadderSeasons(playerId: number, seasonStarts: Promise<SeasonStartContract[]>) {
  const startedAt = performance.now()
  const seasons = (await seasonStarts).filter(({ season }) => season >= firstLadderSeason)

  // both reads together may take as long as any other optional one
  const waitedMs = Math.round(performance.now() - startedAt)
  const timeoutMs = Math.max(optionalRead.timeoutMs - waitedMs, 1)

  const histories = await Promise.all(
    seasons.map(({ season }) => readOptional(() => readLadderSeason(playerId, season, timeoutMs), null)),
  )

  return histories.filter((history) => history !== null)
}

function readMatches(playerId: number): Promise<MatchList<MatchSummaryContract>> {
  return readOptional(() => loadPlayerMatches(playerId, optionalRead), { matches: [], nextCursor: null })
}

async function readLegendPlaces(playerId: number): Promise<PlayerPage['legendPlaces']> {
  const description = `load legend places of player ${playerId}`

  try {
    const { places } = await readApi(
      `/players/${playerId}/legend-places`,
      playerLegendPlacesSchema,
      description,
      optionalRead,
    )

    return places
  } catch (error) {
    if (isNotFound(error)) {
      return []
    }

    throw error
  }
}

function mostPlayedLegendKey(career: PlayerCareerProfileContract | null): string | null {
  const legends = career?.snapshot?.legends ?? []
  const [mostPlayed] = legends.toSorted((left, right) => right.xp - left.xp)

  return mostPlayed?.legendNameKey ?? null
}

const loadLadders = createLaddersByModeLoader()

async function readParts(playerId: number, loadCurrentLadders: typeof loadLadders) {
  const startsRead = readSeasonStarts()

  const [required, clan, seasonStarts, esports, ladderSeasons, legendPlaces, matches, ladders, lastSkinOf] =
    await Promise.all([
      readRequiredParts(playerId),
      readClan(playerId),
      startsRead,
      readEsports(playerId),
      readLadderSeasons(playerId, startsRead),
      readOptional(() => readLegendPlaces(playerId), []),
      readMatches(playerId),
      loadCurrentLadders(),
      readLastSkins([playerId]),
    ])

  return { required, clan, seasonStarts, esports, ladderSeasons, legendPlaces, matches, ladders, lastSkinOf }
}

export async function loadPlayer(playerId: number, loadCurrentLadders = loadLadders): Promise<PlayerPage | null> {
  const parts = await readParts(playerId, loadCurrentLadders)
  const [known, ranked, career] = parts.required
  const { clan, esports, seasonStarts, ladderSeasons, legendPlaces, matches } = parts

  // some players we only know by id, from a leaderboard or a teammate
  if (!known?.name) {
    return null
  }

  const bestLegendNameKey = mostPlayedLegendKey(career) ?? mainLegendKey(known)

  const player: PlayerData = {
    brawlhallaId: known.brawlhallaId,
    name: known.name,
    aliases: known.otherNames,
    clan,
    bestLegendNameKey,
    lastSkinId: parts.lastSkinOf(playerId, bestLegendNameKey),
    currentSeason: withBoardRanks(ranked, known.ranked.oneVsOne?.rank ?? null),
    career,
    esports,
  }

  const homeLadders = homeLaddersOf(known, ranked, parts.ladders)
  const rankedLegends = rankedLegendsWith(ranked, legendPlaces)

  return {
    player,
    homeLadders,
    rankedLegends,
    seasonStarts,
    ladderSeasons,
    legendPlaces: placesStillHeld(legendPlaces, rankedLegends),
    matches,
    loadedAt: new Date().toISOString(),
  }
}

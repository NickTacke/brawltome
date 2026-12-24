import type {
  MatchSummaryContract,
  PlayerCareerProfileContract,
  PlayerContract,
  PlayerEsportsContract,
  PlayerHistoryContract,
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
} from '@brawltome/contracts'
import type { z } from 'zod'
import type { MatchList } from '../components/matches/matches-model'
import { drawnPart } from '../components/player/history/chart-lines'
import type { RegionLadder } from '../components/stats/ladder'
import type { Ladders } from '../components/stats/stats-regions'
import { ApiAnswerError, readApi } from './api'
import { withBoardRanks } from './board-ranks'
import type { LaddersLoader } from './ladders'
import { createLaddersLoader } from './ladders'
import { loadPlayerMatches } from './match-lists'
import { optionalRead, readOptional } from './optional-read'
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
  bestLegendNameKey: string | null
  currentSeason: PlayerRankedProfileContract | null
  career: PlayerCareerProfileContract | null
  // null for nearly everyone: only players with trusted esports results have one
  esports: EsportsProfile | null
}

// everyone on the 1v1 ladder of the player's region, in the steps of the stats page
export type HomeLadder = Pick<RegionLadder, 'region' | 'players'>

export type PlayerPage = {
  player: PlayerData
  // null when the player isn't on it this season, or it couldn't be read
  homeLadder: HomeLadder | null
  seasonStarts: SeasonStartContract[]
  // their 2v2 teams and solo queue, a season each
  ladderSeasons: PlayerHistoryContract[]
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
    if (error instanceof ApiAnswerError && error.status === 404) {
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

// a new season's ladder fills from the top down, so on its first day nearly everyone would seem to be near the bottom
const ladderFillsWithinMs = 24 * 60 * 60 * 1000

function isStillFilling({ startsAt }: Ladders): boolean {
  return Date.now() - Date.parse(startsAt) < ladderFillsWithinMs
}

// a standing from an earlier season says nothing about this season's ladder
function homeLadderOf({ ranked }: PlayerContract, ladders: Ladders | null): HomeLadder | null {
  const standing = ranked.oneVsOne

  if (!ladders || standing?.season !== ladders.season || isStillFilling(ladders)) {
    return null
  }

  const ladder = ladders.ladders.find(({ mode, region }) => mode === '1v1' && region === standing.region)

  return ladder ? { region: ladder.region, players: ladder.players } : null
}

const loadLadders = createLaddersLoader({ modes: ['1v1'], ...optionalRead })

export async function loadPlayer(
  playerId: number,
  loadCurrentLadders: LaddersLoader = loadLadders,
): Promise<PlayerPage | null> {
  const startsRead = readSeasonStarts()

  const [[known, ranked, career], clan, seasonStarts, esports, ladderSeasons, matches, ladders] = await Promise.all([
    readRequiredParts(playerId),
    readClan(playerId),
    startsRead,
    readEsports(playerId),
    readLadderSeasons(playerId, startsRead),
    readMatches(playerId),
    loadCurrentLadders(),
  ])

  // some players we only know by id, from a leaderboard or a teammate
  if (!known?.name) {
    return null
  }

  const player: PlayerData = {
    brawlhallaId: known.brawlhallaId,
    name: known.name,
    aliases: known.otherNames,
    clan,
    bestLegendNameKey: mainLegendKey(known),
    currentSeason: withBoardRanks(ranked, known.ranked.oneVsOne?.rank ?? null),
    career,
    esports,
  }

  const homeLadder = homeLadderOf(known, ladders)

  return { player, homeLadder, seasonStarts, ladderSeasons, matches, loadedAt: new Date().toISOString() }
}

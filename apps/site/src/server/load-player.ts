import type {
  MatchSummaryContract,
  PlayerCareerProfileContract,
  PlayerEsportsContract,
  PlayerHistoryContract,
  PlayerRankedProfileContract,
  PlayerReferenceContract,
  SeasonStartContract,
} from '@brawltome/contracts'
import {
  nullablePlayerCareerProfileSchema,
  nullablePlayerRankedProfileSchema,
  nullablePlayerReferenceSchema,
  playerBoardRanksSchema,
  playerClanMembershipSchema,
  playerEsportsSchema,
  playerHistorySchema,
} from '@brawltome/contracts'
import type { z } from 'zod'
import type { MatchList } from '../components/matches/matches-model'
import { drawnPart } from '../components/player/history/chart-lines'
import { ApiAnswerError, readApi } from './api'
import { withBoardRanks } from './board-ranks'
import { loadPlayerMatches } from './match-lists'
import { optionalRead, readOptional } from './optional-read'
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

export type PlayerPage = {
  player: PlayerData
  seasonStarts: SeasonStartContract[]
  // their 2v2 teams and solo queue, a season each
  ladderSeasons: PlayerHistoryContract[]
  // the first page of the ones whose replay somebody uploaded
  matches: MatchList<MatchSummaryContract>
  // one clock for anything that depends on the time, so the server render and hydration can't disagree
  loadedAt: string
}

type RequiredParts = [
  PlayerReferenceContract | null,
  PlayerRankedProfileContract | null,
  PlayerCareerProfileContract | null,
]

function readBoardRanks(playerId: number, region: string | null) {
  const description = `load board ranks for player ${playerId}`
  const query = region ? `?region=${encodeURIComponent(region)}` : ''
  const path = `/players/${playerId}/board-ranks${query}`

  return readOptional(() => readApi(path, playerBoardRanksSchema, description, optionalRead), null)
}

// the ranks are read after the profile, not beside it, because the regional board to ask for is in the profile
async function readRanked(playerId: number, description: string): Promise<PlayerRankedProfileContract | null> {
  const ranked = await readApi(`/players/${playerId}/ranked`, nullablePlayerRankedProfileSchema, description)

  if (!ranked?.snapshot) {
    return ranked
  }

  const boardRanks = await readBoardRanks(playerId, ranked.snapshot.oneVsOne.region)

  return withBoardRanks(ranked, boardRanks)
}

// thrown messages reach the page's html, so the detail only goes to the server log
async function readRequiredParts(playerId: number): Promise<RequiredParts> {
  const description = `load player ${playerId}`

  try {
    return await Promise.all([
      readApi(`/players/${playerId}/reference`, nullablePlayerReferenceSchema, description),
      readRanked(playerId, description),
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

// the season we began to keep the 2v2 ladders in
const firstLadderSeason = 43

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

export async function loadPlayer(playerId: number): Promise<PlayerPage | null> {
  const startsRead = readSeasonStarts()

  const [[reference, ranked, career], clan, seasonStarts, esports, ladderSeasons, matches] = await Promise.all([
    readRequiredParts(playerId),
    readClan(playerId),
    startsRead,
    readEsports(playerId),
    readLadderSeasons(playerId, startsRead),
    readMatches(playerId),
  ])

  if (!reference) {
    return null
  }

  const player: PlayerData = {
    brawlhallaId: reference.brawlhallaId,
    name: reference.name,
    aliases: reference.aliases,
    clan,
    bestLegendNameKey: reference.bestLegendNameKey ?? null,
    currentSeason: ranked,
    career,
    esports,
  }

  return { player, seasonStarts, ladderSeasons, matches, loadedAt: new Date().toISOString() }
}

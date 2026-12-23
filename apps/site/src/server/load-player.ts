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
  playerMatchesSchema,
} from '@brawltome/contracts'
import type { z } from 'zod'
import { readApi } from './api'
import { withBoardRanks } from './board-ranks'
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
  ladders: PlayerHistoryContract['ladders']
  matches: MatchSummaryContract[]
  // one clock for anything that depends on the time, so the server render and hydration can't disagree
  loadedAt: string
}

// as many as the player page's list has room for
const shownMatches = 8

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

// every ladder of the running season
async function readLadders(playerId: number): Promise<PlayerHistoryContract['ladders']> {
  const description = `load rating history of player ${playerId}`
  const read = () => readApi(`/players/${playerId}/history`, playerHistorySchema, description, optionalRead)
  const history = await readOptional(read, null)

  return history?.ladders ?? []
}

// the ones whose replay somebody uploaded, the newest first
async function readMatches(playerId: number): Promise<MatchSummaryContract[]> {
  const description = `load matches of player ${playerId}`
  const path = `/players/${playerId}/matches?limit=${shownMatches}`
  const read = () => readApi(path, playerMatchesSchema, description, optionalRead)
  const page = await readOptional(read, { matches: [], nextCursor: null })

  return page.matches
}

export async function loadPlayer(playerId: number): Promise<PlayerPage | null> {
  const [[reference, ranked, career], clan, seasonStarts, esports, ladders, matches] = await Promise.all([
    readRequiredParts(playerId),
    readClan(playerId),
    readSeasonStarts(),
    readEsports(playerId),
    readLadders(playerId),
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

  return { player, seasonStarts, ladders, matches, loadedAt: new Date().toISOString() }
}

import type {
  PlayerCareerProfileContract,
  PlayerEsportsContract,
  PlayerRankedProfileContract,
  PlayerReferenceContract,
  SeasonStartContract,
} from '@brawltome/contracts'
import {
  nullablePlayerCareerProfileSchema,
  nullablePlayerRankedProfileSchema,
  nullablePlayerReferenceSchema,
  nullablePlayerValhallanEvidenceSchema,
  playerBoardRanksSchema,
  playerClanMembershipSchema,
  playerEsportsSchema,
  seasonStartsSchema,
} from '@brawltome/contracts'
import type { z } from 'zod'
import { readApi } from './api'
import { withBoardRanks } from './board-ranks'
import { withOfficialValhallanTier } from './official-tier'
import { optionalRead, readOptional } from './optional-read'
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

function readValhallanEvidence(playerId: number) {
  const description = `load valhallan evidence for player ${playerId}`
  const path = `/players/${playerId}/valhallan-evidence`

  return readOptional(() => readApi(path, nullablePlayerValhallanEvidenceSchema, description, optionalRead), null)
}

async function readEsports(playerId: number): Promise<EsportsProfile | null> {
  const description = `load esports for player ${playerId}`
  const read = () => readApi(`/players/${playerId}/esports`, playerEsportsSchema, description, optionalRead)
  const esports = await readOptional(read, null)

  return esports?.profile ?? null
}

function readSeasonStarts() {
  return readOptional(() => readApi('/seasons', seasonStartsSchema, 'load season starts', optionalRead), [])
}

export async function loadPlayer(playerId: number): Promise<PlayerPage | null> {
  const [[reference, ranked, career], clan, evidence, seasonStarts, esports] = await Promise.all([
    readRequiredParts(playerId),
    readClan(playerId),
    readValhallanEvidence(playerId),
    readSeasonStarts(),
    readEsports(playerId),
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
    currentSeason: withOfficialValhallanTier(ranked, evidence),
    career,
    esports,
  }

  return { player, seasonStarts, loadedAt: new Date().toISOString() }
}

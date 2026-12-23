import type { CanonicalPlayerNameEvidence } from './canonical-name'
import { isUsablePlayerName, selectCanonicalPlayerName } from './canonical-name'
import { decodeV0CareerNameCandidate } from './name-encoding'

// every name we have stored for one player
export type StoredPlayerNames = {
  ranked: CanonicalPlayerNameEvidence | null
  career: CanonicalPlayerNameEvidence | null
  leaderboard: CanonicalPlayerNameEvidence | null
  // from the V2 import
  imported: string | null
  // newest first
  aliases: string[]
}

export type NamesById = ReadonlyMap<number, StoredPlayerNames>

export type PlayerNames = { name: string; aliases: string[] }

// name is null for a player we only know by id
export type KnownPlayer = { brawlhallaId: number; name: string | null }

function isSpellingOf(name: string, candidate: string): boolean {
  return candidate === name || decodeV0CareerNameCandidate(candidate) === name
}

// the name a player is shown and found under, and the others we know them by. null when none of them can be shown
export function choosePlayerNames(brawlhallaId: number, stored: StoredPlayerNames): PlayerNames | null {
  const { ranked, career, leaderboard, imported } = stored
  const name = selectCanonicalPlayerName({ brawlhallaId, ranked, career, leaderboard })?.name ?? imported

  if (!name || !isUsablePlayerName(name, brawlhallaId)) {
    return null
  }

  const aliases = new Set(stored.aliases.filter((alias) => !isSpellingOf(name, alias)))

  for (const candidate of [ranked?.name, career?.name, leaderboard?.name, imported]) {
    if (candidate && isUsablePlayerName(candidate, brawlhallaId) && !isSpellingOf(name, candidate)) {
      aliases.add(candidate)
    }
  }

  return { name, aliases: [...aliases] }
}

// the aliases as a person reads them: repaired where the game's API encoded them twice, and each spelling once
export function readableAliases(brawlhallaId: number, { name, aliases }: PlayerNames): string[] {
  const readable = new Map<string, string>()

  for (const alias of aliases) {
    const repaired = decodeV0CareerNameCandidate(alias) ?? alias
    const spelling = repaired.toLowerCase()

    if (isUsablePlayerName(repaired, brawlhallaId) && !readable.has(spelling)) {
      readable.set(spelling, repaired)
    }
  }

  readable.delete(name.toLowerCase())

  return [...readable.values()]
}

export function namesOf(brawlhallaId: number, namesById: NamesById): PlayerNames | null {
  const stored = namesById.get(brawlhallaId)

  return stored ? choosePlayerNames(brawlhallaId, stored) : null
}

export function knownPlayer(brawlhallaId: number, namesById: NamesById): KnownPlayer {
  return { brawlhallaId, name: namesOf(brawlhallaId, namesById)?.name ?? null }
}

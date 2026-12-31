import type { ClanLeaderboardEntry } from './guild-leaderboard'

export type RankedClanEntry = ClanLeaderboardEntry & { previousRank: number | null }

export type ClanLeaderboard = {
  // the UTC day
  collectedOn: string
  // one entry per clan
  entries: ClanLeaderboardEntry[]
}

// the game ranks guilds once a week. no rank differs between two boards of one week, and nearly all do between two
// weeks, so half is far from either
const otherWeekShare = 0.5

function ranksByClan({ entries }: ClanLeaderboard): Map<number, number> {
  return new Map(entries.map(({ clanId, rank }) => [clanId, rank]))
}

export function isOfAnotherWeek(entries: ClanLeaderboardEntry[], earlierBoard: ClanLeaderboard): boolean {
  const earlierRanks = ranksByClan(earlierBoard)
  const known = entries.filter(({ clanId }) => earlierRanks.has(clanId))
  const changed = known.filter(({ clanId, rank }) => earlierRanks.get(clanId) !== rank)

  return changed.length > known.length * otherWeekShare
}

// gives each guild its rank of the week before: the one on the last of the earlier boards that belongs to another week.
// the earlier boards come newest first
export function addPreviousRanks(entries: ClanLeaderboardEntry[], earlierBoards: ClanLeaderboard[]): RankedClanEntry[] {
  const lastBoard = earlierBoards.find((board) => isOfAnotherWeek(entries, board))
  const previousRanks = lastBoard && ranksByClan(lastBoard)

  return entries.map((entry) => ({ ...entry, previousRank: previousRanks?.get(entry.clanId) ?? null }))
}

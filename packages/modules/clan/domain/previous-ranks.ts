import type { ClanLeaderboardEntry } from './guild-leaderboard'

export type RankedClanEntry = ClanLeaderboardEntry & { previousRank: number | null }

export type ClanLeaderboard = {
  // the UTC day
  collectedOn: string
  // one entry per clan
  entries: RankedClanEntry[]
}

const dayMs = 24 * 60 * 60 * 1000
const weekDays = 7

// the game ranks guilds once a week. between two boards of one week next to no rank differs, between two weeks nearly
// all do
const sameWeekShare = 0.1
const newWeekShare = 0.9

function daysBetween(earlierDay: string, laterDay: string): number {
  return (Date.parse(laterDay) - Date.parse(earlierDay)) / dayMs
}

function shareOfChangedRanks(
  entries: ClanLeaderboardEntry[],
  lastEntries: ReadonlyMap<number, RankedClanEntry>,
): number {
  const known = entries.filter(({ clanId }) => lastEntries.has(clanId))
  const changed = known.filter(({ clanId, rank }) => lastEntries.get(clanId)?.rank !== rank)

  return known.length === 0 ? 0 : changed.length / known.length
}

// gives each guild its rank of the week before, going by the last saved board. null when the week turned over while the
// pages were read, which leaves ranks of both weeks on the board
export function addPreviousRanks(
  board: { collectedOn: string; entries: ClanLeaderboardEntry[] },
  lastBoard: ClanLeaderboard | null,
): RankedClanEntry[] | null {
  // more than a week without a board can hide a whole week
  if (!lastBoard || daysBetween(lastBoard.collectedOn, board.collectedOn) > weekDays) {
    return board.entries.map((entry) => ({ ...entry, previousRank: null }))
  }

  const lastEntries = new Map(lastBoard.entries.map((entry) => [entry.clanId, entry]))
  const changedShare = shareOfChangedRanks(board.entries, lastEntries)

  if (changedShare > sameWeekShare && changedShare < newWeekShare) {
    return null
  }

  const isNewWeek = changedShare >= newWeekShare

  return board.entries.map((entry) => {
    const last = lastEntries.get(entry.clanId)
    const previousRank = isNewWeek ? last?.rank : last?.previousRank

    return { ...entry, previousRank: previousRank ?? null }
  })
}

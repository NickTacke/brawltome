import type { Database } from '@brawltome/foundation'
import { and, desc, gte, lt } from 'drizzle-orm'
import type { ClanLeaderboardEntry } from '../domain/guild-leaderboard'
import type { ClanLeaderboard } from '../domain/previous-ranks'
import { leaderboardRanks } from './tables'

// the boards of the days from the first up to and without the last, newest first
export async function listEarlierLeaderboards(
  database: Database,
  { from, before }: { from: string; before: string },
): Promise<ClanLeaderboard[]> {
  const rows = await database.db
    .select({ collectedOn: leaderboardRanks.collectedOn, clanId: leaderboardRanks.clanId, rank: leaderboardRanks.rank })
    .from(leaderboardRanks)
    .where(and(gte(leaderboardRanks.collectedOn, from), lt(leaderboardRanks.collectedOn, before)))
    .orderBy(desc(leaderboardRanks.collectedOn))

  const entriesByDay = new Map<string, ClanLeaderboardEntry[]>()

  for (const { collectedOn, clanId, rank } of rows) {
    const entries = entriesByDay.get(collectedOn) ?? []

    entries.push({ clanId, rank })
    entriesByDay.set(collectedOn, entries)
  }

  return [...entriesByDay].map(([collectedOn, entries]) => ({ collectedOn, entries }))
}

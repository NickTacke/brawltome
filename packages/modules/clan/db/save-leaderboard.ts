import type { Database } from '@brawltome/foundation'
import { eq } from 'drizzle-orm'
import type { RankedClanEntry } from '../domain/previous-ranks'
import { excluded } from './excluded'
import { clans, leaderboardRanks } from './tables'

// weekEnding is the Thursday on which the ranked week ends
type RankedLeaderboard = { collectedOn: string; weekEnding: string; entries: RankedClanEntry[] }

// replaces what was saved for the same day, so the day ends with its last board. a clan seen for the first time gets
// its identity here and its profile and roster from the leaderboard refresh
export async function saveLeaderboard(database: Database, leaderboard: RankedLeaderboard): Promise<void> {
  const { collectedOn, weekEnding, entries } = leaderboard
  const identities = entries.map(({ clanId }) => ({ clanId }))
  const ranks = entries.map((entry) => ({ collectedOn, weekEnding, ...entry }))

  await database.db.transaction(async (transaction) => {
    await transaction.insert(clans).values(identities).onConflictDoNothing()
    await transaction.delete(leaderboardRanks).where(eq(leaderboardRanks.collectedOn, collectedOn))

    await transaction
      .insert(leaderboardRanks)
      .values(ranks)
      .onConflictDoUpdate({
        target: [leaderboardRanks.collectedOn, leaderboardRanks.clanId],
        set: { rank: excluded(leaderboardRanks.rank), previousRank: excluded(leaderboardRanks.previousRank) },
      })
  })
}

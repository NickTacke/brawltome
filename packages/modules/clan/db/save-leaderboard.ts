import type { Database } from '@brawltome/foundation'
import { eq } from 'drizzle-orm'
import type { ClanLeaderboardEntry } from '../domain/guild-leaderboard'
import { excluded } from './excluded'
import { clans, leaderboardRanks } from './tables'

export type ClanLeaderboard = {
  // the UTC day
  collectedOn: string
  // one entry per clan
  entries: ClanLeaderboardEntry[]
}

// replaces what was saved for the same day, so the day ends with its last board. a clan seen for the first time gets
// its identity here and its profile and roster from the leaderboard refresh
export async function saveLeaderboard(database: Database, leaderboard: ClanLeaderboard): Promise<void> {
  const { collectedOn, entries } = leaderboard
  const identities = entries.map(({ clanId }) => ({ clanId }))
  const ranks = entries.map((entry) => ({ collectedOn, ...entry }))

  await database.db.transaction(async (transaction) => {
    await transaction.insert(clans).values(identities).onConflictDoNothing()
    await transaction.delete(leaderboardRanks).where(eq(leaderboardRanks.collectedOn, collectedOn))

    await transaction
      .insert(leaderboardRanks)
      .values(ranks)
      .onConflictDoUpdate({
        target: [leaderboardRanks.collectedOn, leaderboardRanks.clanId],
        set: { rank: excluded(leaderboardRanks.rank) },
      })
  })
}

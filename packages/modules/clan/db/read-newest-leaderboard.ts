import type { Database } from '@brawltome/foundation'
import { eq, max } from 'drizzle-orm'
import type { ClanLeaderboard } from '../domain/previous-ranks'
import { leaderboardRanks } from './tables'

// null before the first board
export async function readNewestLeaderboardDay(database: Database): Promise<string | null> {
  const [row] = await database.db.select({ collectedOn: max(leaderboardRanks.collectedOn) }).from(leaderboardRanks)

  return row?.collectedOn ?? null
}

// null before the first board
export async function readNewestLeaderboard(database: Database): Promise<ClanLeaderboard | null> {
  const collectedOn = await readNewestLeaderboardDay(database)

  if (collectedOn === null) {
    return null
  }

  const entries = await database.db
    .select({
      clanId: leaderboardRanks.clanId,
      rank: leaderboardRanks.rank,
      previousRank: leaderboardRanks.previousRank,
    })
    .from(leaderboardRanks)
    .where(eq(leaderboardRanks.collectedOn, collectedOn))

  return { collectedOn, entries }
}

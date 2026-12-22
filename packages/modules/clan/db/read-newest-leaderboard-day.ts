import type { Database } from '@brawltome/foundation'
import { max } from 'drizzle-orm'
import { leaderboardRanks } from './tables'

// null before the first board
export async function readNewestLeaderboardDay(database: Database): Promise<string | null> {
  const [row] = await database.db.select({ collectedOn: max(leaderboardRanks.collectedOn) }).from(leaderboardRanks)

  return row?.collectedOn ?? null
}

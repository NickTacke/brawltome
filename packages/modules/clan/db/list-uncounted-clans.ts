import type { Database } from '@brawltome/foundation'
import { and, asc, eq, isNull, max } from 'drizzle-orm'
import { leaderboardRanks, profiles, weeklySnapshots } from './tables'

type UncountedClans = { weekStarting: string; limit: number }

// the clans the week's snapshot has yet to ask for, those the game ranks first, since that is the board people open
export async function listUncountedClans(
  database: Database,
  { weekStarting, limit }: UncountedClans,
): Promise<number[]> {
  const newestBoard = database.db.select({ collectedOn: max(leaderboardRanks.collectedOn) }).from(leaderboardRanks)

  const isOnNewestBoard = and(
    eq(leaderboardRanks.clanId, profiles.clanId),
    eq(leaderboardRanks.collectedOn, newestBoard),
  )

  const isOfThisWeek = and(eq(weeklySnapshots.clanId, profiles.clanId), eq(weeklySnapshots.weekStarting, weekStarting))

  // nulls sort last, so the clans without a rank follow
  const rows = await database.db
    .select({ clanId: profiles.clanId })
    .from(profiles)
    .leftJoin(weeklySnapshots, isOfThisWeek)
    .leftJoin(leaderboardRanks, isOnNewestBoard)
    .where(isNull(weeklySnapshots.clanId))
    .orderBy(asc(leaderboardRanks.rank), asc(profiles.clanId))
    .limit(limit)

  return rows.map(({ clanId }) => clanId)
}

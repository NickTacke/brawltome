import type { Database } from '@brawltome/foundation'
import { and, asc, eq, isNotNull, isNull, max, or } from 'drizzle-orm'
import { clans, leaderboardRanks, profiles, weeklySnapshots } from './tables'

type UncountedClans = { weekStarting: string; limit: number }

// the clans the week's snapshot has yet to ask for, those the game ranks first, since that is the board people open. one
// new on it counts too before its profile was ever fetched, or it would have no points for a week. the others need a
// profile, which leaves out those that never answered
export async function listUncountedClans(
  database: Database,
  { weekStarting, limit }: UncountedClans,
): Promise<number[]> {
  const newestBoard = database.db.select({ collectedOn: max(leaderboardRanks.collectedOn) }).from(leaderboardRanks)

  const isOnNewestBoard = and(eq(leaderboardRanks.clanId, clans.clanId), eq(leaderboardRanks.collectedOn, newestBoard))

  const isOfThisWeek = and(eq(weeklySnapshots.clanId, clans.clanId), eq(weeklySnapshots.weekStarting, weekStarting))

  // nulls sort last, so the clans without a rank follow
  const rows = await database.db
    .select({ clanId: clans.clanId })
    .from(clans)
    .leftJoin(profiles, eq(profiles.clanId, clans.clanId))
    .leftJoin(weeklySnapshots, isOfThisWeek)
    .leftJoin(leaderboardRanks, isOnNewestBoard)
    .where(and(isNull(weeklySnapshots.clanId), or(isNotNull(profiles.clanId), isNotNull(leaderboardRanks.clanId))))
    .orderBy(asc(leaderboardRanks.rank), asc(clans.clanId))
    .limit(limit)

  return rows.map(({ clanId }) => clanId)
}

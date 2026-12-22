import type { Database } from '@brawltome/foundation'
import { and, eq, max } from 'drizzle-orm'
import type { PlayerClanMembership } from '../domain/clan-profile'
import { leaderboardRanks, members, profiles } from './tables'

export async function getPlayerMembership(
  database: Database,
  brawlhallaId: number,
): Promise<PlayerClanMembership | null> {
  const newestBoard = database.db.select({ collectedOn: max(leaderboardRanks.collectedOn) }).from(leaderboardRanks)

  const isOnNewestBoard = and(
    eq(leaderboardRanks.clanId, members.clanId),
    eq(leaderboardRanks.collectedOn, newestBoard),
  )

  const [membership] = await database.db
    .select({
      clanId: members.clanId,
      clanName: profiles.clanName,
      clanXp: profiles.clanXp,
      clanLifetimeXp: profiles.clanLifetimeXp,
      personalXp: members.xp,
      weekRank: leaderboardRanks.rank,
    })
    .from(members)
    .innerJoin(profiles, eq(profiles.clanId, members.clanId))
    .leftJoin(leaderboardRanks, isOnNewestBoard)
    .where(eq(members.brawlhallaId, brawlhallaId))

  return membership ?? null
}

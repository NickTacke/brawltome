import type { Database } from '@brawltome/foundation'
import { eq } from 'drizzle-orm'
import type { PlayerClanMembership } from '../domain/clan-profile'
import { members, profiles } from './tables'

export async function getPlayerMembership(
  database: Database,
  brawlhallaId: number,
): Promise<PlayerClanMembership | null> {
  const [membership] = await database.db
    .select({
      clanId: members.clanId,
      clanName: profiles.clanName,
      clanXp: profiles.clanXp,
      clanLifetimeXp: profiles.clanLifetimeXp,
      personalXp: members.xp,
    })
    .from(members)
    .innerJoin(profiles, eq(profiles.clanId, members.clanId))
    .where(eq(members.brawlhallaId, brawlhallaId))

  return membership ?? null
}

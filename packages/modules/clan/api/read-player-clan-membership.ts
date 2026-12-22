import type { ClanMembershipContract } from '@brawltome/contracts'
import type { Database } from '@brawltome/foundation'
import { getPlayerMembership } from '../db/get-player-membership'
import type { PlayerClanMembership } from '../domain/clan-profile'
import { tierOfClan } from '../domain/clan-tier'

// the xp figures stay internal
function toPublicClanMembership(membership: PlayerClanMembership): ClanMembershipContract {
  const { clanId, clanName, clanXp, weekRank } = membership

  return { clanId, clanName, tier: tierOfClan(clanXp).tier, weekRank }
}

export async function readPlayerClanMembership(
  database: Database,
  brawlhallaId: number,
): Promise<ClanMembershipContract | null> {
  const membership = await getPlayerMembership(database, brawlhallaId)

  if (!membership) {
    return null
  }

  return toPublicClanMembership(membership)
}

import type { ClanStandingContract } from '@brawltome/contracts'
import type { Database } from '@brawltome/foundation'
import { getClanStanding } from '../db/get-clan-standing'
import { tierOfClan } from '../domain/clan-tier'

// null when the profile was never fetched
export async function readClanStanding(database: Database, clanId: number): Promise<ClanStandingContract | null> {
  const standing = await getClanStanding(database, clanId)

  if (!standing) {
    return null
  }

  const { clanXp, ...ranks } = standing

  return { ...ranks, tier: tierOfClan(clanXp).tier }
}

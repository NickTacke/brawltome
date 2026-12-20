import type { ClanProfileContract } from '@brawltome/contracts'
import type { Database } from '@brawltome/foundation'
import { getClanProfile } from '../db/get-clan-profile'
import { toClanProfileContract } from './clan-profile-contract'

// null when the profile was never fetched
export async function readClanProfile(database: Database, clanId: number): Promise<ClanProfileContract | null> {
  const clan = await getClanProfile(database, clanId)

  if (!clan) {
    return null
  }

  return toClanProfileContract(clan)
}

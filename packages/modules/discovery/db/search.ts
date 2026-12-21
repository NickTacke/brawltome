import type { Sql } from '@brawltome/foundation'
import type { DiscoverySearchResult } from '../domain/model'
import { normalizeDiscoveryTerm } from '../domain/model'
import { searchClans } from './search-clans'
import { searchPlayers } from './search-players'

export async function search(client: Sql, rawQuery: string): Promise<DiscoverySearchResult> {
  const query = normalizeDiscoveryTerm(rawQuery)

  if ([...query].length < 2) {
    return { players: [], clans: [] }
  }

  const [players, clans] = await Promise.all([searchPlayers(client, query), searchClans(client, query)])

  return { players, clans }
}

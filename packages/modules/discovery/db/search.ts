import type { Sql } from '@brawltome/foundation'
import type { DiscoverySearchResult } from '../domain/model'
import { normalizeDiscoveryTerm, queryWithoutTag } from '../domain/model'
import { searchClans } from './search-clans'
import { searchPlayers } from './search-players'

async function searchNames(client: Sql, query: string): Promise<DiscoverySearchResult> {
  if ([...query].length < 2) {
    return { players: [], clans: [] }
  }

  const [players, clans] = await Promise.all([searchPlayers(client, query), searchClans(client, query)])

  return { players, clans }
}

export async function search(client: Sql, rawQuery: string): Promise<DiscoverySearchResult> {
  const query = normalizeDiscoveryTerm(rawQuery)
  const result = await searchNames(client, query)
  const hasResult = result.players.length + result.clans.length > 0
  const shorterQuery = hasResult ? null : queryWithoutTag(query)

  // players type a tag they don't have in their name, or had before
  return shorterQuery === null ? result : searchNames(client, shorterQuery)
}

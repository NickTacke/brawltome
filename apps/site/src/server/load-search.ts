import type { DiscoveryClanHitContract, DiscoveryPlayerHitContract } from '@brawltome/contracts'
import { discoverySearchOutputSchema } from '@brawltome/contracts'
import { readApi } from './api'
import { readLastSkins } from './last-skins'
import { logFailure } from './telemetry'

export type FoundPlayer = DiscoveryPlayerHitContract & { lastSkinId?: number | null }

export type SearchResults = { players: FoundPlayer[]; guilds: DiscoveryClanHitContract[] }

// a short limit, the visitor is waiting with the field open
const searchTimeoutMs = 5_000

// kept in the api's order, which already puts old names last
export async function loadSearch(query: string): Promise<SearchResults> {
  const path = `/search?query=${encodeURIComponent(query)}`

  try {
    const { players, clans } = await readApi(path, discoverySearchOutputSchema, 'search', {
      timeoutMs: searchTimeoutMs,
    })

    const lastSkinOf = await readLastSkins(players.map(({ brawlhallaId }) => brawlhallaId))

    const dressed = players.map((player) => ({
      ...player,
      lastSkinId: lastSkinOf(player.brawlhallaId, player.bestLegendNameKey),
    }))

    return { players: dressed, guilds: clans }
  } catch (error) {
    // the message reaches the browser, so the detail only goes to the server log
    logFailure('site.search.load_failed', error)

    throw new Error('search failed')
  }
}

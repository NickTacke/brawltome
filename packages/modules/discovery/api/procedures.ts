import { discoverySearchInputSchema, discoverySearchOutputSchema } from '@brawltome/contracts'
import type { ModuleRuntime } from '@brawltome/foundation'
import { internalProcedure } from '@brawltome/foundation'
import type { DiscoverySearchResult } from '../model'
import { createPostgresDiscovery } from '../postgres'

function countSearch(runtime: ModuleRuntime, result: DiscoverySearchResult): void {
  const outcome = result.players.length + result.clans.length > 0 ? 'hit' : 'miss'

  try {
    runtime.metrics?.add('search_requests_total', 1, { outcome })
  } catch {
    // a count must never fail a search
  }
}

export function createDiscoveryProcedures(runtime: ModuleRuntime) {
  const discovery = createPostgresDiscovery(runtime.database)

  const search = internalProcedure
    .route({
      method: 'GET',
      path: '/search',
      operationId: 'discovery.search',
      summary: 'Search players and guilds by name',
      tags: ['discovery'],
    })
    .input(discoverySearchInputSchema)
    .output(discoverySearchOutputSchema)
    .handler(async ({ input }) => {
      const result = await discovery.search(input.query)

      countSearch(runtime, result)

      return result
    })

  return { search }
}

import type { DiscoveryClanHitContract, DiscoveryPlayerHitContract } from '@brawltome/contracts'
import { useEffect, useState } from 'react'
import { track } from '@/lib/analytics/browser'
import type { AnalyticsEventInput } from '@/lib/analytics/schema'
import { trpc } from '@/lib/trpc'

type SearchSource = Extract<AnalyticsEventInput, { name: 'search.failed' }>['source']

export interface LocalSearchResult {
  query: string
  players: DiscoveryPlayerHitContract[]
  clans: DiscoveryClanHitContract[]
  failed: boolean
}

const MAX_LATENCY_MS = 600_000

/**
 * Searches players and clans while `isActive`. The last result stays visible while a newer query runs; a failed
 * search keeps the previous hits. Going inactive drops the result.
 */
export function useLocalSearch(query: string, source: SearchSource, isActive: boolean) {
  const [result, setResult] = useState<LocalSearchResult | null>(null)

  if (!isActive && result !== null) {
    setResult(null)
  }

  useEffect(() => {
    if (!isActive) {
      return
    }

    let cancelled = false
    const started = performance.now()
    const latencyMs = () => Math.min(Math.round(performance.now() - started), MAX_LATENCY_MS)

    trpc.search.local
      .query({ query })
      .then((data) => {
        if (cancelled) {
          return
        }

        track({
          name: 'search.performed',
          source,
          query,
          results: Math.min(data.players.length + data.clans.length, 100),
          aliasResults: Math.min(data.players.filter((player) => player.matchedAlias).length, 100),
          latencyMs: latencyMs(),
        })

        setResult({ query, players: data.players, clans: data.clans, failed: false })
      })
      .catch(() => {
        if (cancelled) {
          return
        }

        track({ name: 'search.failed', source, latencyMs: latencyMs() })

        setResult((previous) => ({
          query,
          players: previous?.players ?? [],
          clans: previous?.clans ?? [],
          failed: true,
        }))
      })

    return () => {
      cancelled = true
    }
  }, [query, source, isActive])

  const isSearching = isActive && result?.query !== query

  return { result, isSearching }
}

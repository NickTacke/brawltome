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

// isActive false clears the result; isEnabled false only stops new searches, so the result stays up while its
// surface fades out
type SearchOptions = { isActive: boolean; isEnabled?: boolean }

// the last result stays up while a newer query runs, and a failed search keeps the previous hits
export function useLocalSearch(query: string, source: SearchSource, options: SearchOptions) {
  const { isActive, isEnabled = true } = options
  const [result, setResult] = useState<LocalSearchResult | null>(null)

  if (!isActive && result !== null) {
    setResult(null)
  }

  useEffect(() => {
    if (!isActive || !isEnabled) {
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
  }, [query, source, isActive, isEnabled])

  const isSearching = isActive && isEnabled && result?.query !== query

  return { result, isSearching }
}

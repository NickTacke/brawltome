import type { ReactNode } from 'react'
import { createContext, useContext, useMemo, useState } from 'react'

// a request to play the match from a moment; the count tells two requests for the same moment apart
export type WatchRequest = { timeMs: number; count: number }

type Watching = { request: WatchRequest | null; watch: (timeMs: number) => void }

const WatchContext = createContext<Watching | null>(null)

export function WatchProvider({ children }: { children: ReactNode }) {
  const [request, setRequest] = useState<WatchRequest | null>(null)

  const watching = useMemo<Watching>(() => {
    const watch = (timeMs: number) => setRequest((previous) => ({ timeMs, count: (previous?.count ?? 0) + 1 }))

    return { request, watch }
  }, [request])

  return <WatchContext value={watching}>{children}</WatchContext>
}

export function useWatchRequest(): WatchRequest | null {
  return useContext(WatchContext)?.request ?? null
}

// null on a page without a replay
export function useWatch(): ((timeMs: number) => void) | null {
  return useContext(WatchContext)?.watch ?? null
}

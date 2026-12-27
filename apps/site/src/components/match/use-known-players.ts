import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { railAccount } from '../rail/use-rail-account'
import type { KnownPlayers } from './opening-player'

declare module '@tanstack/react-router' {
  interface HistoryState {
    // the match was opened from this player's page
    cameFromPlayerId?: number
  }
}

function readCameFromId(): number | null {
  const state: unknown = window.history.state
  const id = typeof state === 'object' && state !== null && 'cameFromPlayerId' in state ? state.cameFromPlayerId : null

  return typeof id === 'number' ? id : null
}

// who the page was opened from is only asked for as it opens
const neverChanges = () => () => {}
const notKnown = () => null

function readOwnId(): number | null {
  const account = railAccount.current()

  return account.kind === 'signedIn' ? (account.verifiedPlayer?.brawlhallaId ?? null) : null
}

// who is looking, as far as the browser knows. the server knows neither, so its html is the same for everybody.
// the rail reads the account on every page, and this waits for that same read, so nothing is loaded for it
export function useKnownPlayers(): KnownPlayers {
  const ownId = useSyncExternalStore(railAccount.subscribe, readOwnId, notKnown)
  const cameFromId = useSyncExternalStore(neverChanges, readCameFromId, notKnown)
  const [isFinal, setIsFinal] = useState(false)

  useEffect(() => {
    let isShown = true

    void railAccount.loadOnce().then(() => {
      if (isShown) {
        setIsFinal(true)
      }
    })

    return () => {
      isShown = false
    }
  }, [])

  return useMemo(() => ({ ownId, cameFromId, isFinal }), [ownId, cameFromId, isFinal])
}

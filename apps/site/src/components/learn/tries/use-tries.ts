import { useSyncExternalStore } from 'react'
import type { Tries } from './tries'
import { noTries, pageTries } from './tries'

// none on the server, which doesn't know them
export function useTries(): Tries {
  return useSyncExternalStore(pageTries.subscribe, pageTries.now, () => noTries)
}

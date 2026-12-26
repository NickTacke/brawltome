import { useSyncExternalStore } from 'react'
import type { TimeStore } from '../../viewer/time-store'
import type { Rest } from '../moments/rest'
import { restOf } from '../moments/rest'
import type { Called } from './step-run'

export function useRest(time: TimeStore, called: Called): Rest {
  return useSyncExternalStore(
    time.subscribe,
    () => restOf(called, time.get()),
    () => null,
  )
}

// how many of a moment's hits have landed where the replay is. it draws again only when one lands
export function useLanded(time: TimeStore, { startMs, hits }: Called): number {
  const read = () => hits.filter((hit) => startMs + hit.offsetMs <= time.get()).length

  return useSyncExternalStore(time.subscribe, read, () => 0)
}

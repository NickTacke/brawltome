import { useSyncExternalStore } from 'react'
import type { TimeStore } from '../../viewer/time-store'
import type { Called } from './step-run'

// what a moment still has to come from where the replay stands
export type Rest = 'string' | 'ko' | null

// null too before its first hit, as the replay gets there by itself
export function useRest(time: TimeStore, { startMs, endMs, hits, ko }: Called): Rest {
  const read = (): Rest => {
    const nowMs = time.get()
    const landed = hits.filter((hit) => startMs + hit.offsetMs <= nowMs).length

    if (landed === 0 || nowMs >= endMs) {
      return null
    }

    if (landed < hits.length) {
      return 'string'
    }

    return ko ? 'ko' : null
  }

  return useSyncExternalStore(time.subscribe, read, () => null)
}

// how many of a moment's hits have landed where the replay is. it draws again only when one lands
export function useLanded(time: TimeStore, { startMs, hits }: Called): number {
  const read = () => hits.filter((hit) => startMs + hit.offsetMs <= time.get()).length

  return useSyncExternalStore(time.subscribe, read, () => 0)
}

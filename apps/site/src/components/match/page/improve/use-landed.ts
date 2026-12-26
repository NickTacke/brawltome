import { useSyncExternalStore } from 'react'
import type { TimeStore } from '../../viewer/time-store'
import type { Called } from './step-run'

// how many of a moment's hits have landed where the replay is. it draws again only when one lands
export function useLanded(time: TimeStore, { startMs, hits }: Called): number {
  const read = () => hits.filter((hit) => startMs + hit.offsetMs <= time.get()).length

  return useSyncExternalStore(time.subscribe, read, () => 0)
}

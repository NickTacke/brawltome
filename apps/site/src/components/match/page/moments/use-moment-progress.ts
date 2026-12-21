import { useSyncExternalStore } from 'react'
import type { TimeStore } from '../../viewer/time-store'
import type { StoryMoment } from '../match-story'
import type { MomentProgress } from './moment-progress'
import { progressAt } from './moment-progress'

// follows the clock but draws again only when a moment begins or a hit lands. a moment asked for is the current one
// from the start of its run-up
export function useMomentProgress(time: TimeStore, moments: StoryMoment[], target: number | null): MomentProgress {
  const read = () => {
    const { index, landed } = progressAt(moments, time.get())

    return `${index}:${landed}`
  }

  const [index = -1, landed = 0] = useSyncExternalStore(time.subscribe, read, () => '-1:0')
    .split(':')
    .map(Number)

  if (target !== null && target !== index) {
    return { index: target, landed: 0 }
  }

  return { index, landed }
}

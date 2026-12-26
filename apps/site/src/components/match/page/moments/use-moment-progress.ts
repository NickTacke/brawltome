import { useSyncExternalStore } from 'react'
import type { TimeStore } from '../../viewer/time-store'
import type { StoryMoment } from '../match-story'
import type { MomentProgress, Place } from './moment-progress'
import { progressAt } from './moment-progress'

// the same text for as long as the list looks the same: "4 2" is on the fifth, with two of its hits landed
function textOf({ index, landed }: MomentProgress): string {
  return `${index} ${landed}`
}

function progressOf(text: string): MomentProgress {
  const [index = -1, landed = 0] = text.split(' ').map(Number)

  return { index, landed }
}

const beforeAll = textOf({ index: -1, landed: 0 })

// follows the clock but draws again only when a moment begins or a hit lands
export function useMomentProgress(time: TimeStore, moments: StoryMoment[], place: Place): MomentProgress {
  const read = () => textOf(progressAt(moments, time.get(), place))

  return progressOf(useSyncExternalStore(time.subscribe, read, () => beforeAll))
}

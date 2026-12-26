import { useSyncExternalStore } from 'react'
import type { TimeStore } from '../../viewer/time-store'
import type { StoryMoment } from '../match-story'
import type { MomentProgress, Place } from './moment-progress'
import { progressAt } from './moment-progress'

// the same text for as long as the list looks the same: "4 3:2 4:1" is on the fifth, with two hits of the fourth landed
function textOf({ index, landed }: MomentProgress): string {
  return [index, ...[...landed].map(([played, count]) => `${played}:${count}`)].join(' ')
}

function progressOf(text: string): MomentProgress {
  const [index = '-1', ...played] = text.split(' ')

  const landed = played.map((each): [number, number] => {
    const [moment = -1, count = 0] = each.split(':').map(Number)

    return [moment, count]
  })

  return { index: Number(index), landed: new Map(landed) }
}

const beforeAll = textOf({ index: -1, landed: new Map() })

// follows the clock but draws again only when a moment begins or ends, or a hit lands
export function useMomentProgress(time: TimeStore, moments: StoryMoment[], place: Place): MomentProgress {
  const read = () => textOf(progressAt(moments, time.get(), place))

  return progressOf(useSyncExternalStore(time.subscribe, read, () => beforeAll))
}

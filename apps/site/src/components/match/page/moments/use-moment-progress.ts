import { useSyncExternalStore } from 'react'
import type { TimeStore } from '../../viewer/time-store'
import type { StoryMoment } from '../match-story'
import type { MomentProgress } from './moment-progress'
import { progressAt } from './moment-progress'

type Place = { target: number | null; stop: number | null }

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

// follows the clock but draws again only when a moment begins or ends, or a hit lands. a moment asked for is the current
// one from the start of its run-up, and one the replay halts on until it plays on
export function useMomentProgress(time: TimeStore, moments: StoryMoment[], drive: Place): MomentProgress {
  const { target, stop } = drive
  const read = () => textOf(progressAt(moments, time.get(), stop))
  const progress = progressOf(useSyncExternalStore(time.subscribe, read, () => beforeAll))

  if (target !== null && target !== progress.index) {
    return { index: target, landed: new Map([[target, 0]]) }
  }

  return progress
}

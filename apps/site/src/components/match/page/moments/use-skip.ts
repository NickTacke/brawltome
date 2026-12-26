import type { ReplaySkip } from '@brawltome/replay-viewer'
import { useCallback, useMemo, useSyncExternalStore } from 'react'
import type { TimeStore } from '../../viewer/time-store'
import type { StoryMoment } from '../match-story'
import { useLatest } from '../use-latest'
import { progressAt } from './moment-progress'
import type { MomentDrive } from './use-moment-drive'

// the steps of a set that is being watched, and whether it has one on each side
export type SetSteps = { step: (direction: -1 | 1) => void; hasPrevious: boolean; hasNext: boolean }

const labels = {
  list: { previousLabel: 'Previous opening', nextLabel: 'Next opening' },
  set: { previousLabel: 'Previous one', nextLabel: 'Next one' },
}

// the replay's own previous and next buttons, for the openings the list shows, or for a set that is being watched when
// it has steps of its own. it draws the viewer again only where one of them ends
export function useSkip(
  time: TimeStore,
  moments: StoryMoment[],
  drive: MomentDrive,
  ofSet: SetSteps | null,
): ReplaySkip {
  const { shown, target, stop } = drive
  const stepRef = useLatest(ofSet?.step ?? drive.step)
  const readIndex = () => target ?? progressAt(moments, time.get(), stop).index
  const first = shown[0]?.index ?? Infinity
  const last = shown.at(-1)?.index ?? -Infinity

  const hasPrevious = useSyncExternalStore(
    time.subscribe,
    () => ofSet?.hasPrevious ?? first <= readIndex(),
    () => false,
  )

  const hasNext = useSyncExternalStore(
    time.subscribe,
    () => ofSet?.hasNext ?? last > readIndex(),
    () => true,
  )

  const onSkip = useCallback((direction: -1 | 1) => stepRef.current(direction), [stepRef])
  const said = ofSet ? labels.set : labels.list

  return useMemo(() => ({ ...said, hasPrevious, hasNext, onSkip }), [said, hasPrevious, hasNext, onSkip])
}

import type { ReplaySkip } from '@brawltome/replay-viewer'
import { useCallback, useMemo, useSyncExternalStore } from 'react'
import type { TimeStore } from '../../viewer/time-store'
import type { StoryMoment } from '../match-story'
import { useLatest } from '../use-latest'
import { progressAt } from './moment-progress'
import type { MomentDrive } from './use-moment-drive'

type Step = (direction: -1 | 1) => void

// the replay's own previous and next buttons, for the openings the list shows, or for the clips of a pressed mark when
// it has a step of its own. it draws the viewer again only where one of them ends
export function useSkip(
  time: TimeStore,
  moments: StoryMoment[],
  drive: MomentDrive,
  stepOfMark: Step | null,
): ReplaySkip {
  const { shown, target, stop } = drive
  const stepRef = useLatest(stepOfMark ?? drive.step)
  const readIndex = () => target ?? progressAt(moments, time.get(), stop).index
  const first = shown[0]?.index ?? Infinity
  const last = shown.at(-1)?.index ?? -Infinity
  // the clips of a mark go round
  const isOfMark = stepOfMark !== null

  const hasPrevious = useSyncExternalStore(
    time.subscribe,
    () => isOfMark || first <= readIndex(),
    () => false,
  )

  const hasNext = useSyncExternalStore(
    time.subscribe,
    () => isOfMark || last > readIndex(),
    () => true,
  )

  const onSkip = useCallback((direction: -1 | 1) => stepRef.current(direction), [stepRef])

  return useMemo(
    () => ({ previousLabel: 'Previous opening', nextLabel: 'Next opening', hasPrevious, hasNext, onSkip }),
    [hasPrevious, hasNext, onSkip],
  )
}

import type { ReplaySkip } from '@brawltome/replay-viewer'
import { useCallback, useMemo, useSyncExternalStore } from 'react'
import type { TimeStore } from '../../viewer/time-store'
import type { StoryMoment } from '../match-story'
import { useLatest } from '../use-latest'
import { progressAt } from './moment-progress'
import type { MomentDrive } from './use-moment-drive'

// the replay's own previous and next buttons, for the openings the list shows. it draws the viewer again only where one
// of them ends
export function useSkip(time: TimeStore, moments: StoryMoment[], drive: MomentDrive): ReplaySkip {
  const { shown, target, stop } = drive
  const stepRef = useLatest(drive.step)
  const readIndex = () => target ?? progressAt(moments, time.get(), stop).index
  const first = shown[0]?.index ?? Infinity
  const last = shown.at(-1)?.index ?? -Infinity

  const hasPrevious = useSyncExternalStore(
    time.subscribe,
    () => first <= readIndex(),
    () => false,
  )

  const hasNext = useSyncExternalStore(
    time.subscribe,
    () => last > readIndex(),
    () => true,
  )

  const onSkip = useCallback((direction: -1 | 1) => stepRef.current(direction), [stepRef])

  return useMemo(
    () => ({ previousLabel: 'Previous opening', nextLabel: 'Next opening', hasPrevious, hasNext, onSkip }),
    [hasPrevious, hasNext, onSkip],
  )
}

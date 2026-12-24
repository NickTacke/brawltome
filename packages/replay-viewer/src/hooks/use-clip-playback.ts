import type { RefObject } from 'react'
import { useEffect, useRef } from 'react'
import type { Stretch } from '../video/stretch'
import type { SaveState } from '../video/use-saved-video'
import { useIsomorphicLayoutEffect, useLatest } from './use-latest'
import type { Playback } from './use-playback'

// plays a clip over and over while it is picked. once it no longer is, the replay rests on the clip's start, or where it
// was before when nothing came of it. it has to come after the page was told of the clip, so the page knows what this
// playing is for
export function useClipPlayback(state: SaveState, playback: Playback, withinRef: RefObject<Stretch | null>): void {
  const playbackRef = useLatest(playback)
  const picked = state.status === 'picking' ? state.stretch : null
  const isPicking = picked !== null
  const stateRef = useLatest(state)
  const lastRef = useRef<Stretch | null>(null)
  const stepBeforeRef = useRef(0)

  useIsomorphicLayoutEffect(() => {
    withinRef.current = picked
    lastRef.current = picked ?? lastRef.current
  }, [picked, withinRef])

  useEffect(() => {
    const last = lastRef.current
    const { current: now } = stateRef

    // one that failed and is dragged again shows where it is dragged to
    if (last === null || (now.status === 'picking' && now.isHeld)) {
      return
    }

    const { step, seek, setPlaying } = playbackRef.current

    setPlaying(isPicking)

    if (isPicking) {
      stepBeforeRef.current = step
      seek(last.fromStep)

      return
    }

    seek(now.status === 'idle' ? stepBeforeRef.current : last.fromStep)
    lastRef.current = null
  }, [isPicking, playbackRef, stateRef])
}

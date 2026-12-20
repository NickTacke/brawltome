import type { RefObject } from 'react'
import type { Fullscreen } from './use-fullscreen'
import type { Playback } from './use-playback'
import { useReplayKeys } from './use-replay-keys'

type StageKeys = {
  frameRef: RefObject<HTMLElement | null>
  playback: Playback
  fullscreen: Fullscreen
  onStep: (direction: -1 | 1, isLong: boolean) => void
  onFoldLanes: () => void
  // brings the controls back, as moving the pointer does
  onUsed: () => void
  onReplayStop?: () => void
  onLeave?: () => void
}

export function useStageKeys(keys: StageKeys) {
  const { frameRef, playback, fullscreen, onStep, onFoldLanes, onUsed, onReplayStop, onLeave } = keys

  useReplayKeys(frameRef, (event) => {
    if (event.key === ' ') {
      playback.toggle()
    } else if (event.key === 'ArrowLeft') {
      onStep(-1, event.shiftKey)
    } else if (event.key === 'ArrowRight') {
      onStep(1, event.shiftKey)
    } else if (event.key === 't' || event.key === 'T') {
      onFoldLanes()
    } else if (event.key === 'f' || event.key === 'F') {
      fullscreen.toggle()
    }
    // the browser leaves its own fullscreen on Escape; this covers the overlay and a browser that passes the key on
    else if (event.key === 'Escape' && fullscreen.isOn) {
      fullscreen.exit()
    } else if ((event.key === 'r' || event.key === 'R') && onReplayStop) {
      onReplayStop()
    } else if (event.key === 'Escape' && onLeave) {
      onLeave()
    } else {
      return false
    }

    onUsed()

    return true
  })
}

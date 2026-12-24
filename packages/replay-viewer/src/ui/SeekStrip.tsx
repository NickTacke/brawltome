import type { Timeline } from '@brawltome/replay-core'
import type { FocusEvent, PointerEvent, ReactNode } from 'react'
import { useRef } from 'react'
import { pageKeyHandlers } from '../hooks/page-keys'
import type { BusyState, SavedVideo } from '../video/use-saved-video'
import { isMatchSaved } from '../video/use-saved-video'

type SeekStripProps = {
  // the page's own seek line, whose keys are its own
  isPages: boolean
  timeline: Timeline
  state: BusyState | undefined
  video: SavedVideo | undefined
  children: ReactNode
}

// the line stays put under a pointer that is on it, however far that takes the clip
function holdWhilePressed({ button, pointerId }: PointerEvent, video: SavedVideo): void {
  if (button !== 0) {
    return
  }

  const onEnd = (event: globalThis.PointerEvent) => {
    if (event.pointerId !== pointerId) {
      return
    }

    window.removeEventListener('pointerup', onEnd, true)
    window.removeEventListener('pointercancel', onEnd, true)
    // once what is under the pointer has read where on the line it was let go
    setTimeout(() => video.release(pointerId))
  }

  video.hold(pointerId)
  // capture, as a page's own line may keep the event to itself
  window.addEventListener('pointerup', onEnd, true)
  window.addEventListener('pointercancel', onEnd, true)
}

// the room of the seek line, whichever one it is. while a clip is picked it shows only the part of the match round it:
// the line is then as many times wider than its room as the match is longer than that part, so what lies on it at a
// share of the match stays right
export function SeekStrip({ isPages, timeline, state, video, children }: SeekStripProps) {
  const rootRef = useRef<HTMLDivElement>(null)
  const whole = Math.max(timeline.endStep - timeline.startStep, 1)
  const window = state?.window
  const steps = window ? Math.max(window.toStep - window.fromStep, 1) : whole
  const before = window ? window.fromStep - timeline.startStep : 0

  // the keyboard can get to a KO that lies beside the part shown
  const onFocus = (event: FocusEvent<HTMLElement>) => {
    const room = rootRef.current?.getBoundingClientRect()
    const box = event.target.getBoundingClientRect()
    const middle = box.left + box.width / 2

    if (room && state && box.width < room.width && (middle < room.left || middle > room.right)) {
      video?.slide(((middle - (room.left + room.width / 2)) / room.width) * steps)
    }
  }

  return (
    <div
      ref={rootRef}
      className={`btv-seek ${isPages ? 'btv-seek-page' : ''}`}
      data-zoomed={state !== undefined && !isMatchSaved(state)}
      data-held={state?.status === 'picking' && state.isHeld}
      onPointerDownCapture={(event) => state && video && holdWhilePressed(event, video)}
      onFocus={onFocus}
      {...(isPages ? pageKeyHandlers : {})}
    >
      <div
        className="btv-seek-strip"
        style={{ width: `${(whole / steps) * 100}%`, marginLeft: `${(-before / steps) * 100}%` }}
      >
        {children}
      </div>
    </div>
  )
}

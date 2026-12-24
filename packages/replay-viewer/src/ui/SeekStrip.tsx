import type { Timeline } from '@brawltome/replay-core'
import type { ReactNode } from 'react'
import { pageKeyHandlers } from '../hooks/page-keys'
import type { BusyState } from '../video/use-saved-video'
import { isMatchSaved } from '../video/use-saved-video'

type SeekStripProps = {
  // the page's own seek line, whose keys are its own
  isPages: boolean
  timeline: Timeline
  state: BusyState | undefined
  children: ReactNode
}

// the room of the seek line, whichever one it is. while a clip is picked it shows only the part of the match round it:
// the line is then as many times wider than its room as the match is longer than that part, so what lies on it at a
// share of the match stays right
export function SeekStrip({ isPages, timeline, state, children }: SeekStripProps) {
  const whole = Math.max(timeline.endStep - timeline.startStep, 1)
  const window = state?.window
  const steps = window ? Math.max(window.toStep - window.fromStep, 1) : whole
  const before = window ? window.fromStep - timeline.startStep : 0

  return (
    <div
      className={`btv-seek ${isPages ? 'btv-seek-page' : ''}`}
      data-zoomed={state !== undefined && !isMatchSaved(state)}
      data-held={state?.status === 'picking' && state.isHeld}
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

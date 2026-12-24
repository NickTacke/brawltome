import type { Timeline } from '@brawltome/replay-core'
import { stepMsOf } from '@brawltome/replay-core'
import type { KeyboardEvent } from 'react'
import { useRef } from 'react'
import type { ClipPart } from '../hooks/use-clip-drag'
import { useClipDrag } from '../hooks/use-clip-drag'
import type { Playback } from '../hooks/use-playback'
import type { BusyState, SavedVideo } from '../video/use-saved-video'
import { isMatchSaved } from '../video/use-saved-video'
import { formatClock } from './format'

type StretchProps = { timeline: Timeline; state: BusyState; video: SavedVideo; playback: Playback }

const parts: Array<{ part: ClipPart; name: string }> = [
  { part: 'whole', name: 'Clip' },
  { part: 'fromStep', name: 'Clip start' },
  { part: 'toStep', name: 'Clip end' },
]

const keyMovesMs: Record<string, number> = {
  ArrowLeft: -100,
  ArrowDown: -100,
  ArrowRight: 100,
  ArrowUp: 100,
  PageDown: -1000,
  PageUp: 1000,
  Home: -Infinity,
  End: Infinity,
}

// null while the clip can be dragged
function doneOf(state: BusyState): number | null {
  switch (state.status) {
    case 'saving': {
      return state.percent
    }

    case 'saved': {
      return 100
    }

    case 'failed': {
      return isMatchSaved(state) ? 0 : null
    }

    case 'picking': {
      return null
    }
  }
}

// the part of the match a video is made of, as a frame over the seek line. while it is picked it can be dragged, by
// either end or as a whole, and while it is saved it fills
export function TrackStretch({ timeline, state, video, playback }: StretchProps) {
  const { startStep, endStep } = timeline
  const { stretch, window } = state
  const stepMs = stepMsOf(timeline)
  const layerRef = useRef<HTMLDivElement>(null)
  const done = doneOf(state)

  const { handlers, moveTo } = useClipDrag({
    layerRef,
    timeline,
    stretch,
    window,
    canDrag: done === null,
    isHeld: state.status === 'picking' && state.isHeld,
    video,
    playback,
  })

  const percentOf = (step: number) => ((step - startStep) / Math.max(endStep - startStep, 1)) * 100

  const onKeyDown = (part: ClipPart) => (event: KeyboardEvent<HTMLElement>) => {
    const byMs = keyMovesMs[event.key]

    if (byMs === undefined || event.altKey || event.ctrlKey || event.metaKey) {
      return
    }

    event.preventDefault()
    playback.setPlaying(false)
    moveTo(part, stretch[part === 'whole' ? 'fromStep' : part] + (byMs * (event.shiftKey ? 10 : 1)) / stepMs)
  }

  const left = percentOf(stretch.fromStep)
  const right = percentOf(stretch.toStep)

  const placeOf: Record<ClipPart, { left: string; width?: string }> = {
    whole: { left: `${left}%`, width: `${right - left}%` },
    fromStep: { left: `${left}%` },
    toStep: { left: `${right}%` },
  }

  return (
    <div ref={layerRef} className="btv-stretch-layer">
      <span className="btv-stretch-off" style={{ left: 0, width: `${left}%` }} />
      <span className="btv-stretch-off" style={{ right: 0, width: `${100 - right}%` }} />
      {done === null ? (
        parts.map(({ part, name }) => {
          const step = stretch[part === 'whole' ? 'fromStep' : part]

          return (
            <span
              key={part}
              className={part === 'whole' ? 'btv-stretch' : 'btv-stretch-end'}
              data-end={part}
              role="slider"
              tabIndex={0}
              aria-label={name}
              aria-valuemin={startStep}
              aria-valuemax={endStep}
              aria-valuenow={Math.round(step)}
              aria-valuetext={formatClock((step - startStep) * stepMs)}
              style={placeOf[part]}
              {...handlers(part)}
              onKeyDown={onKeyDown(part)}
            />
          )
        })
      ) : (
        <span className="btv-stretch" data-made="true" style={placeOf.whole}>
          <span className="btv-stretch-done" style={{ width: `${done}%` }} />
        </span>
      )}
    </div>
  )
}

import type { Timeline } from '@brawltome/replay-core'
import { stepMsOf } from '@brawltome/replay-core'
import type { KeyboardEvent, PointerEvent } from 'react'
import { useRef } from 'react'
import type { Stretch } from '../video/stretch'
import type { SaveState } from '../video/use-saved-video'
import { formatClock } from './format'

type StretchProps = {
  timeline: Timeline
  state: Exclude<SaveState, { status: 'idle' }>
  // where an end was dragged or stepped to
  onMove: (wanted: Stretch, end: End) => void
}

type End = keyof Stretch

const ends: Array<{ end: End; name: string }> = [
  { end: 'fromStep', name: 'Clip start' },
  { end: 'toStep', name: 'Clip end' },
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

// the part of the match a video is made of, laid over the track. while it is picked both ends can be dragged, and
// while it is saved it fills
export function TrackStretch({ timeline, state, onMove }: StretchProps) {
  const { startStep, endStep } = timeline
  const { stretch } = state
  const stepMs = stepMsOf(timeline)
  const layerRef = useRef<HTMLDivElement>(null)
  // where a drag took hold, and the step its end was on
  const grabRef = useRef({ atPx: 0, step: 0 })
  const percentOf = (step: number) => ((step - startStep) / Math.max(endStep - startStep, 1)) * 100

  const move = (end: End, step: number) => onMove({ ...stretch, [end]: step }, end)

  const onPointerDown = (end: End) => (event: PointerEvent<HTMLSpanElement>) => {
    if (event.button === 0) {
      event.currentTarget.setPointerCapture(event.pointerId)
      grabRef.current = { atPx: event.clientX, step: stretch[end] }
    }
  }

  // by as much as the pointer went, since it rarely takes hold of an end right on its edge
  const onPointerMove = (end: End) => (event: PointerEvent<HTMLSpanElement>) => {
    const widthPx = layerRef.current?.getBoundingClientRect().width ?? 0

    if (widthPx > 0 && event.currentTarget.hasPointerCapture(event.pointerId)) {
      const { atPx, step } = grabRef.current

      move(end, step + ((event.clientX - atPx) / widthPx) * (endStep - startStep))
    }
  }

  const onKeyDown = (end: End) => (event: KeyboardEvent<HTMLSpanElement>) => {
    const byMs = keyMovesMs[event.key]

    if (byMs === undefined || event.altKey || event.ctrlKey || event.metaKey) {
      return
    }

    event.preventDefault()
    move(end, stretch[end] + (byMs * (event.shiftKey ? 10 : 1)) / stepMs)
  }

  const left = percentOf(stretch.fromStep)
  const width = percentOf(stretch.toStep) - left

  return (
    <div ref={layerRef} className="btv-stretch-layer">
      <span className="btv-stretch" style={{ left: `${left}%`, width: `${width}%` }}>
        {state.status === 'saving' ? (
          <span className="btv-stretch-done" style={{ width: `${state.percent}%` }} />
        ) : null}
      </span>
      {state.status === 'picking'
        ? ends.map(({ end, name }) => (
            <span
              key={end}
              className="btv-stretch-end"
              data-end={end}
              role="slider"
              tabIndex={0}
              aria-label={name}
              aria-valuemin={startStep}
              aria-valuemax={endStep}
              aria-valuenow={Math.round(stretch[end])}
              aria-valuetext={formatClock((stretch[end] - startStep) * stepMs)}
              style={{ left: `${percentOf(stretch[end])}%` }}
              onPointerDown={onPointerDown(end)}
              onPointerMove={onPointerMove(end)}
              onKeyDown={onKeyDown(end)}
            />
          ))
        : null}
    </div>
  )
}

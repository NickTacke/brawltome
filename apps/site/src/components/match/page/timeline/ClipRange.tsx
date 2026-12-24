import type { ReplayClip, ReplayViewerHandle } from '@brawltome/replay-viewer'
import type { KeyboardEvent, PointerEvent } from 'react'
import { useRef } from 'react'
import { momentClock } from '../../match-format'
import type { Store } from '../../viewer/time-store'
import { useStoreValue } from '../../viewer/time-store'
import type { ViewerClock } from '../../viewer/use-viewer-review'
import { stepOfTime, timeOfStep } from '../../viewer/use-viewer-review'
import { shareOf } from './timeline-place'

type End = keyof ReplayClip

const ends = [
  { end: 'fromStep', name: 'Clip start', look: 'right-full rounded-l-md' },
  { end: 'toStep', name: 'Clip end', look: 'left-full rounded-r-md' },
] as const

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

// to a tenth of a second, which is as little as a key moves an end
const clipClock = (timeMs: number) => `${momentClock(timeMs)}.${Math.floor(timeMs / 100) % 10}`

type ClipRangeProps = {
  clip: Store<ReplayClip | null>
  clock: ViewerClock
  durationMs: number
  viewer: ReplayViewerHandle | null
  onSeek: (timeMs: number) => void
}

// the clip someone is about to save, as a frame over the timeline with an end to drag on either side
export function ClipRange({ clip, clock, durationMs, viewer, onSeek }: ClipRangeProps) {
  const picked = useStoreValue(clip)
  const layerRef = useRef<HTMLDivElement>(null)
  // where a drag took hold, and the time its end was at
  const grabRef = useRef({ atPx: 0, timeMs: 0 })

  if (!picked) {
    return null
  }

  const shareAt = (step: number) => shareOf(timeOfStep(clock, step), durationMs)
  const from = shareAt(picked.fromStep) * 100
  const to = shareAt(picked.toStep) * 100

  // the viewer keeps the clip inside the match, so the replay shows the moment its end really went to
  const move = (end: End, wantedMs: number) => {
    const timeMs = Math.min(Math.max(wantedMs, 0), durationMs)
    const moved = viewer?.setClip({ ...picked, [end]: stepOfTime(clock, timeMs) })

    if (moved) {
      onSeek(timeOfStep(clock, moved[end]))
    }
  }

  const onPointerDown = (end: End, event: PointerEvent<HTMLSpanElement>) => {
    if (event.button === 0) {
      event.currentTarget.setPointerCapture(event.pointerId)
      grabRef.current = { atPx: event.clientX, timeMs: timeOfStep(clock, picked[end]) }
    }
  }

  // by as much as the pointer went, since the ends stand outside the clip
  const onPointerMove = (end: End, event: PointerEvent<HTMLSpanElement>) => {
    const widthPx = layerRef.current?.getBoundingClientRect().width ?? 0

    if (widthPx > 0 && event.currentTarget.hasPointerCapture(event.pointerId)) {
      const { atPx, timeMs } = grabRef.current

      move(end, timeMs + ((event.clientX - atPx) / widthPx) * durationMs)
    }
  }

  const onKeyDown = (end: End, event: KeyboardEvent) => {
    const byMs = keyMovesMs[event.key]

    if (byMs === undefined || event.altKey || event.ctrlKey || event.metaKey) {
      return
    }

    event.preventDefault()
    move(end, timeOfStep(clock, picked[end]) + byMs * (event.shiftKey ? 10 : 1))
  }

  return (
    <div ref={layerRef} className="absolute -inset-y-1 inset-x-0 z-10">
      <span className="absolute inset-y-0 left-0 bg-ink/70" style={{ width: `${from}%` }} />
      {/* as far as the face of a KO at the very end reaches */}
      <span className="absolute inset-y-0 -right-3 bg-ink/70" style={{ left: `${to}%` }} />
      <div
        className="absolute inset-y-0 border-y-2 border-strong"
        style={{ left: `${from}%`, width: `${to - from}%` }}
        role="group"
        aria-label="Clip"
      >
        {ends.map(({ end, name, look }) => (
          <span
            key={end}
            role="slider"
            tabIndex={0}
            aria-label={name}
            aria-valuemin={0}
            aria-valuemax={Math.round(durationMs / 1000)}
            aria-valuenow={Math.round(timeOfStep(clock, picked[end]) / 1000)}
            aria-valuetext={clipClock(timeOfStep(clock, picked[end]))}
            className={`pointer-events-auto absolute -inset-y-0.5 flex w-3 cursor-ew-resize touch-none items-center justify-center bg-strong outline-none before:absolute before:-inset-x-2 before:-inset-y-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${look}`}
            onPointerDown={(event) => onPointerDown(end, event)}
            onPointerMove={(event) => onPointerMove(end, event)}
            onKeyDown={(event) => onKeyDown(end, event)}
          >
            <span className="h-3 w-0.5 rounded-full bg-ink/60" />
          </span>
        ))}
      </div>
    </div>
  )
}

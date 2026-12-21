import { timeAt } from '@brawltome/replay-core'
import type { PointerEvent } from 'react'
import { useRef, useState } from 'react'
import type { Playback } from '../hooks/use-playback'
import type { Knockout } from '../knockouts'
import type { Match } from '../match'
import { formatClock, formatDuration } from './format'

type TrackProps = { match: Match; playback: Playback; knockouts: Knockout[] }

function percent(fraction: number): string {
  return `${Math.min(Math.max(fraction, 0), 1) * 100}%`
}

// the match as a line to drag along, with a tick at each KO in the colour of the player who was knocked out
export function Track({ match, playback, knockouts }: TrackProps) {
  const trackRef = useRef<HTMLDivElement>(null)
  const [hoverStep, setHoverStep] = useState<number | null>(null)
  const { timeline } = match
  const span = Math.max(timeline.endStep - timeline.startStep, 1)
  const fractionOf = (step: number) => (step - timeline.startStep) / span

  const stepAtPointer = (event: PointerEvent<HTMLDivElement>) => {
    const box = trackRef.current?.getBoundingClientRect()
    const ratio = box && box.width > 0 ? (event.clientX - box.left) / box.width : 0

    return Math.round(timeline.startStep + Math.min(Math.max(ratio, 0), 1) * span)
  }

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId)
    playback.seek(stepAtPointer(event))
  }

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const step = stepAtPointer(event)

    setHoverStep(step)

    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      playback.seek(step)
    }
  }

  const now = formatClock(timeAt(timeline, playback.step))
  const played = percent(fractionOf(playback.step))

  return (
    <div
      ref={trackRef}
      className="btv-track"
      role="slider"
      tabIndex={0}
      aria-label="Seek"
      aria-valuemin={timeline.startStep}
      aria-valuemax={timeline.endStep}
      aria-valuenow={Math.round(playback.step)}
      aria-valuetext={now}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerLeave={() => setHoverStep(null)}
    >
      <div className="btv-track-rail">
        <div className="btv-track-played" style={{ width: played }} />
      </div>
      {knockouts.map((knockout) => (
        <span
          key={`${knockout.slot}:${knockout.step}`}
          className="btv-track-ko"
          style={{ left: percent(fractionOf(knockout.step)), background: match.colors.get(knockout.slot) }}
        />
      ))}
      <span className="btv-track-thumb" style={{ left: played }} />
      {hoverStep === null ? null : (
        <span className="btv-track-tip" style={{ left: percent(fractionOf(hoverStep)) }}>
          {formatDuration(timeAt(timeline, hoverStep))}
        </span>
      )}
    </div>
  )
}

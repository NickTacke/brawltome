import type { Timeline } from '@brawltome/replay-core'
import { stepAt, timeAt } from '@brawltome/replay-core'
import type { KeyboardEvent, PointerEvent } from 'react'
import { useState } from 'react'
import type { Playback } from '../hooks/use-playback'
import type { Knockout } from '../knockouts'
import type { Match } from '../match'
import { formatClock, formatDuration } from './format'

type TrackProps = { match: Match; playback: Playback; knockouts: Knockout[] }

function percent(fraction: number): string {
  return `${Math.min(Math.max(fraction, 0), 1) * 100}%`
}

function fractionOf(timeline: Timeline, step: number): number {
  return (step - timeline.startStep) / Math.max(timeline.endStep - timeline.startStep, 1)
}

// the step a slider key moves to: arrows a second, page keys ten, home and end the ends
export function trackKeyStep(timeline: Timeline, key: string, step: number): number | undefined {
  const byMs = (ms: number) => stepAt(timeline, timeAt(timeline, step) + ms)

  switch (key) {
    case 'ArrowLeft':
    case 'ArrowDown': {
      return byMs(-1000)
    }

    case 'ArrowRight':
    case 'ArrowUp': {
      return byMs(1000)
    }

    case 'PageDown': {
      return byMs(-10_000)
    }

    case 'PageUp': {
      return byMs(10_000)
    }

    case 'Home': {
      return timeline.startStep
    }

    case 'End': {
      return timeline.endStep
    }

    default: {
      return undefined
    }
  }
}

function useTrackPointer(timeline: Timeline, playback: Playback) {
  const [hoverStep, setHoverStep] = useState<number | null>(null)

  const stepAtPointer = (event: PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect()
    const ratio = box.width > 0 ? (event.clientX - box.left) / box.width : 0
    const span = timeline.endStep - timeline.startStep

    return Math.round(timeline.startStep + Math.min(Math.max(ratio, 0), 1) * span)
  }

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) {
      return
    }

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

  const onPointerLeave = () => setHoverStep(null)

  return { hoverStep, onPointerDown, onPointerMove, onPointerLeave }
}

function KnockoutTicks({ match, knockouts }: Pick<TrackProps, 'match' | 'knockouts'>) {
  return knockouts.map((knockout) => (
    <span
      key={`${knockout.slot}:${knockout.step}`}
      className="btv-track-ko"
      style={{
        left: percent(fractionOf(match.timeline, knockout.step)),
        background: match.colors.get(knockout.slot),
      }}
    />
  ))
}

// the match as a line to drag along, with a tick at each KO in the colour of the player who was knocked out
export function Track({ match, playback, knockouts }: TrackProps) {
  const { timeline } = match
  const { hoverStep, ...pointer } = useTrackPointer(timeline, playback)
  const played = percent(fractionOf(timeline, playback.step))

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = trackKeyStep(timeline, event.key, playback.step)

    if (step === undefined || event.altKey || event.ctrlKey || event.metaKey) {
      return
    }

    event.preventDefault()
    playback.seek(step)
  }

  return (
    <div
      className="btv-track"
      role="slider"
      tabIndex={0}
      aria-label="Seek"
      aria-valuemin={timeline.startStep}
      aria-valuemax={timeline.endStep}
      aria-valuenow={Math.round(playback.step)}
      aria-valuetext={formatClock(timeAt(timeline, playback.step))}
      onKeyDown={onKeyDown}
      {...pointer}
    >
      <div className="btv-track-rail">
        <div className="btv-track-played" style={{ width: played }} />
      </div>
      <KnockoutTicks match={match} knockouts={knockouts} />
      <span className="btv-track-thumb" style={{ left: played }} />
      {hoverStep === null ? null : (
        <span className="btv-track-tip" style={{ left: percent(fractionOf(timeline, hoverStep)) }}>
          {formatDuration(timeAt(timeline, hoverStep))}
        </span>
      )}
    </div>
  )
}

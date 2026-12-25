import type { Match } from '@brawltome/match-drawing'
import type { Timeline } from '@brawltome/replay-core'
import { stepAt, timeAt } from '@brawltome/replay-core'
import type { KeyboardEvent, PointerEvent } from 'react'
import { useRef, useState } from 'react'
import type { Playback } from '../hooks/use-playback'
import type { Knockout } from '../knockouts'
import type { ReplayMarker } from '../markers'
import { markerAt, PICK_RADIUS_PX } from '../markers'
import { formatClock, formatDuration } from './format'

export type TrackMarkers = {
  markers: ReplayMarker[]
  activeMarker: string | undefined
  // a marker picked on the track, after the viewer moved to it or asked to
  onMarkerSelect: ((id: string) => void) | undefined
}

type TrackProps = {
  match: Match
  playback: Playback
  knockouts: Knockout[]
  marked: TrackMarkers
  // the step the keys count from: the shown one, or the start of the clip they move
  keyStep: number
}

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

type Hover = { step: number; marker: ReplayMarker | undefined }

// a marker pressed stays picked while the pointer keeps within the pick radius, so a shaky press or a finger never
// drags off it
type Press = { pointerPx: number; marker: ReplayMarker | undefined }

function isOnPressedMarker(press: Press | null, pointerPx: number): boolean {
  return press?.marker !== undefined && Math.abs(pointerPx - press.pointerPx) <= PICK_RADIUS_PX
}

function useTrackPointer(timeline: Timeline, playback: Playback, marked: TrackMarkers) {
  const [hover, setHover] = useState<Hover | null>(null)
  const pressRef = useRef<Press | null>(null)

  const pointOf = (event: PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect()
    const pointerPx = event.clientX - box.left
    const ratio = box.width > 0 ? pointerPx / box.width : 0
    const span = timeline.endStep - timeline.startStep
    const step = Math.round(timeline.startStep + Math.min(Math.max(ratio, 0), 1) * span)
    const marker = markerAt(marked.markers, pointerPx, (each) => fractionOf(timeline, each.step) * box.width)

    return { step, marker, pointerPx }
  }

  // a press on a marker lands on it exactly and tells the page; anywhere else it seeks to the point
  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) {
      return
    }

    event.currentTarget.setPointerCapture(event.pointerId)

    const { step, marker, pointerPx } = pointOf(event)

    pressRef.current = { pointerPx, marker }

    if (!marker) {
      playback.seek(step)

      return
    }

    playback.seek(marker.step)
    marked.onMarkerSelect?.(marker.id)
  }

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const point = pointOf(event)
    const isDragging = event.currentTarget.hasPointerCapture(event.pointerId)

    setHover(isDragging ? { step: point.step, marker: undefined } : point)

    if (!isDragging || isOnPressedMarker(pressRef.current, point.pointerPx)) {
      return
    }

    pressRef.current = null
    playback.seek(point.step)
  }

  const onPointerUp = () => {
    pressRef.current = null
  }

  const onPointerLeave = () => setHover(null)

  return { hover, onPointerDown, onPointerMove, onPointerUp, onPointerLeave }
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

function MarkerTicks({ match, marked }: Pick<TrackProps, 'match' | 'marked'>) {
  return marked.markers.map((marker) => (
    <span
      key={marker.id}
      className="btv-track-marker"
      data-active={marker.id === marked.activeMarker}
      style={{ left: percent(fractionOf(match.timeline, marker.step)), background: marker.color }}
    />
  ))
}

function TrackTip({ timeline, hover }: { timeline: Timeline; hover: Hover }) {
  const step = hover.marker?.step ?? hover.step
  const time = formatDuration(timeAt(timeline, step))
  const label = hover.marker?.label

  return (
    <span className="btv-track-tip" style={{ left: percent(fractionOf(timeline, step)) }}>
      {label ? `${time} · ${label}` : time}
    </span>
  )
}

// the match as a line to drag along, with a tick at each KO in the colour of the player who was knocked out, and the
// page's markers above it
export function Track({ match, playback, knockouts, marked, keyStep }: TrackProps) {
  const { timeline } = match
  const { hover, ...pointer } = useTrackPointer(timeline, playback, marked)
  const played = percent(fractionOf(timeline, playback.step))

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = trackKeyStep(timeline, event.key, keyStep)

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
      <MarkerTicks match={match} marked={marked} />
      <span className="btv-track-thumb" style={{ left: played }} />
      {hover === null ? null : <TrackTip timeline={timeline} hover={hover} />}
    </div>
  )
}

import type { MatchInsights, Moment } from '@brawltome/contracts'
import type { Timeline } from '@brawltome/replay-art'
import type { PointerEvent } from 'react'
import { useMemo } from 'react'
import { lanePlayersOf, startsSide } from './lane-players'
import { PlayerLane } from './PlayerLane'
import { TimelineHover } from './TimelineHover'
import { TimelineScrubber } from './TimelineScrubber'
import { usePlotHover } from './use-plot-hover'

// the knob on top shows it can be dragged
function Playhead({ share }: { share: number }) {
  return (
    <span
      className="pointer-events-none absolute -inset-y-1 z-20 w-0.5 -translate-x-1/2 rounded-full bg-strong before:absolute before:-top-1 before:left-1/2 before:size-1.5 before:-translate-x-1/2 before:rounded-full before:bg-strong"
      style={{ left: `${share * 100}%` }}
    />
  )
}

type MatchTimelineProps = {
  insights: MatchInsights
  timeline: Timeline | null
  selectedSlot: number
  timeMs: number
  onSeek: (timeMs: number) => void
  stops: Moment[]
  stopIndex: number
  onGoTo: (position: number) => void
  // true when the timeline lies along the stage's top edge
  opensBelow: boolean
  // the scrubber moves with keys of its own, as nothing else does where it sits
  hasSliderKeys?: boolean
}

export function MatchTimeline(props: MatchTimelineProps) {
  const { insights, timeMs, stops } = props
  const { durationMs } = insights.insights.stage
  const lanes = useMemo(() => lanePlayersOf(insights), [insights])
  const { plotRef, hover, track, clear } = usePlotHover()
  const placed = stops.map((stop, position) => ({ stop, position }))

  // a mouse reads out where it rests, not while it scrubs, as the stage then shows the moment itself. a finger can't
  // rest without pressing, so it reads out while pressed
  function readOut(event: PointerEvent) {
    const isPressed = event.buttons !== 0
    const isReading = event.pointerType === 'mouse' ? !isPressed : isPressed

    if (isReading) {
      track(event)
    } else {
      clear()
    }
  }

  return (
    // ml-9 is the gutter for who each lane is
    <div className="relative mr-1 ml-9">
      {/* pointer-only readout, the slider and the stops are controls of their own */}
      <div
        ref={plotRef}
        className="relative grid gap-0.5"
        onPointerDown={readOut}
        onPointerMove={readOut}
        onPointerUp={readOut}
        onPointerCancel={clear}
        onPointerLeave={clear}
      >
        {lanes.map((lane, index) => (
          <PlayerLane
            key={lane.player.slot}
            lane={lane}
            hasAirBefore={lanes.length > 2 && startsSide(lanes, index)}
            durationMs={durationMs}
            stops={placed.filter(({ stop }) => stop.victim === lane.player.slot)}
            stopIndex={props.stopIndex}
            onGoTo={props.onGoTo}
          />
        ))}
        <TimelineScrubber
          label="Match time"
          timeMs={timeMs}
          durationMs={durationMs}
          onSeek={props.onSeek}
          hasKeys={props.hasSliderKeys}
        />
        {hover ? (
          <span className="pointer-events-none absolute inset-y-0 w-px bg-strong/40" style={{ left: hover.leftPx }} />
        ) : null}
        <Playhead share={timeMs / durationMs} />
      </div>
      {hover ? (
        <TimelineHover
          hover={hover}
          insights={insights}
          lanes={lanes}
          timeline={props.timeline}
          selectedSlot={props.selectedSlot}
          opensBelow={props.opensBelow}
        />
      ) : null}
    </div>
  )
}

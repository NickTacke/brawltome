import type { MatchInsights } from '@brawltome/contracts'
import type { Timeline } from '@brawltome/replay-art'
import type { CSSProperties } from 'react'
import { posesAt } from '../stage/pose'
import type { LanePlayer } from './lane-players'
import { TimelineReadout } from './TimelineReadout'
import { pointerTimeMs } from './timeline-readout'
import type { PlotHover } from './use-plot-hover'

// how near the pointer reads out an exchange or a KO, as a share of the match
const reachShare = 0.006

type TimelineHoverProps = {
  hover: PlotHover
  insights: MatchInsights
  lanes: LanePlayer[]
  timeline: Timeline | null
  selectedSlot: number
  opensBelow: boolean
}

// w-max keeps it from shrinking near the timeline's end; on a phone its players wrap instead
const readoutWidth = 'w-max phone:max-w-full'

// in the viewer's fullscreen its page area scrolls and would clip a readout above the lanes, so there it is placed
// on the screen. the viewer is the box it is placed in, and in fullscreen that box is the screen
const aboveOnScreen =
  '[.btv:fullscreen_&]:fixed [.btv:fullscreen_&]:bottom-[calc(100vh-var(--plot-top))] [.btv:fullscreen_&]:left-[var(--screen-x)]'

// shifted back by the same share of its own width, so it never runs past either end of the timeline
export function TimelineHover({ hover, insights, lanes, timeline, selectedSlot, opensBelow }: TimelineHoverProps) {
  const { moments, knockouts, stage } = insights.insights
  const timeMs = pointerTimeMs(hover.share, stage.durationMs, stage.stepMs)
  const reachMs = stage.durationMs * reachShare
  const near = moments.filter((moment) => Math.abs(moment.timeMs - timeMs) <= reachMs)
  const moment = near.find((entry) => entry.victim === selectedSlot || entry.attacker === selectedSlot) ?? near[0]
  const knockout = knockouts.find((entry) => Math.abs(entry.timeMs - timeMs) <= reachMs * 2)
  const poses = timeline ? posesAt(timeline, stage.box, timeMs) : []
  const leftShare = hover.share * 100

  const place: CSSProperties = {
    // a class, not an inline left, so the fullscreen class can move it to the pointer
    '--share-left': `${leftShare}%`,
    transform: `translateX(-${leftShare}%)`,
    '--screen-x': `${hover.screenX}px`,
    '--plot-top': `${hover.plotTopPx}px`,
  }

  return (
    <div
      className={`pointer-events-none absolute left-[var(--share-left)] z-40 ${readoutWidth} ${opensBelow ? 'top-full pt-2' : `bottom-full pb-2 ${aboveOnScreen}`}`}
      style={place}
    >
      <TimelineReadout
        timeMs={timeMs}
        lanes={lanes}
        poses={poses}
        moment={moment ?? null}
        knockout={knockout ?? null}
      />
    </div>
  )
}

import type { ReplayViewerHandle } from '@brawltome/replay-viewer'
import { useRef } from 'react'
import type { ViewerClock } from '../../viewer/use-viewer-review'
import { stepOfTime } from '../../viewer/use-viewer-review'

// a stop is made a few frames after the hit, so the hit itself is on screen
const holdMs = 60
// the last stretch before it plays slowed, so the eye is there when it lands
const easeMs = 450
// the end of a string is left a moment, so its last hit is seen to send them off
const settleMs = 500

export type ReplayAccess = { viewer: ReplayViewerHandle | null; clock: ViewerClock | null }

// plays the replay up to a stop. it does nothing until the replay is there
export function useReplayRun({ viewer, clock }: ReplayAccess) {
  // read by the viewer's callbacks, which can fire before the page has drawn the new state
  const isHeadingRef = useRef(false)
  // the step the viewer last moved to. its own getStep is a render behind while it calls the page
  const movedRef = useRef<{ viewer: ReplayViewerHandle | null; step: number } | null>(null)

  const onStep = (step: number) => {
    movedRef.current = { viewer, step }
  }

  const stepNow = () => (movedRef.current?.viewer === viewer ? movedRef.current.step : (viewer?.getStep() ?? 0))

  // plays up to a stop, from where the replay is when no start is given
  const playUpTo = (stopMs: number, slowMs: number, fromMs?: number) => {
    if (!viewer || !clock) {
      return
    }

    const from = fromMs === undefined ? undefined : stepOfTime(clock, fromMs)

    isHeadingRef.current = true

    void viewer.playTo(stepOfTime(clock, stopMs), { from, slowMs }).then((result) => {
      if (result === 'arrived') {
        isHeadingRef.current = false
      }
    })
  }

  // until the hit at hitMs lands
  const headFor = (hitMs: number, fromMs?: number) => playUpTo(hitMs + holdMs, easeMs, fromMs)

  // on until what ends at endMs is over, and what it did can be seen
  const playOut = (endMs: number) => playUpTo(endMs + settleMs, 0)

  // on with the match from there, with no stop
  const playFrom = (fromMs: number) => {
    if (!viewer || !clock) {
      return
    }

    isHeadingRef.current = false
    viewer.seek(stepOfTime(clock, fromMs))
    viewer.play()
  }

  // whether the stop on hitMs is still to come. by step, as a stop lies between two of them
  const isAhead = (hitMs: number) => clock !== null && stepOfTime(clock, hitMs + holdMs) > stepNow()

  // the replay was moved by hand, so no stop is waiting any more
  const forgetStop = () => {
    isHeadingRef.current = false
  }

  const onPlaying = (isPlaying: boolean) => {
    if (!isPlaying) {
      forgetStop()
    }
  }

  return {
    headFor,
    playOut,
    playFrom,
    isAhead,
    forgetStop,
    onPlaying,
    onStep,
    stepNow,
    isHeading: () => isHeadingRef.current,
  }
}

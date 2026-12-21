import type { ReplayViewerHandle } from '@brawltome/replay-viewer'
import { useRef } from 'react'
import type { ViewerClock } from '../../viewer/use-viewer-review'
import { stepOfTime } from '../../viewer/use-viewer-review'

// a stop is made this long after the last hit, once it has been seen to land
const holdMs = 450

export type ReplayAccess = { viewer: ReplayViewerHandle | null; clock: ViewerClock | null }

// plays the replay on from a time, or up to a stop. it does nothing until the replay is there
export function useReplayRun({ viewer, clock }: ReplayAccess) {
  // read by the viewer's callbacks, which can fire before the page has drawn the new state
  const isHeadingRef = useRef(false)
  const isPlayingRef = useRef(false)
  // the step the viewer last moved to. its own getStep is a render behind while it calls the page
  const movedRef = useRef<{ viewer: ReplayViewerHandle | null; step: number } | null>(null)

  const onStep = (step: number) => {
    movedRef.current = { viewer, step }
  }

  const stepNow = () => (movedRef.current?.viewer === viewer ? movedRef.current.step : (viewer?.getStep() ?? 0))

  // plays until the hit at endMs has been seen, from where the replay is when no start is given
  const headFor = (endMs: number, fromMs?: number) => {
    if (!viewer || !clock) {
      return
    }

    const from = fromMs === undefined ? undefined : stepOfTime(clock, fromMs)

    isHeadingRef.current = true

    void viewer.playTo(stepOfTime(clock, endMs + holdMs), { from }).then((result) => {
      if (result === 'arrived') {
        isHeadingRef.current = false
      }
    })
  }

  const playFrom = (timeMs: number) => {
    if (!viewer || !clock) {
      return
    }

    // play first, so a replay at its end doesn't start the match again
    viewer.play()
    viewer.seek(stepOfTime(clock, timeMs))
  }

  // whether the stop after endMs is still to come. by step, as a stop lies between two of them
  const isAhead = (endMs: number) => clock !== null && stepOfTime(clock, endMs + holdMs) > stepNow()

  // a seek to where it is ends the way to the stop and lets the replay play on
  const letGo = () => {
    if (isHeadingRef.current && viewer) {
      isHeadingRef.current = false
      viewer.seek(stepNow())
    }
  }

  // the replay was moved by hand, so no stop is waiting any more
  const forgetStop = () => {
    isHeadingRef.current = false
  }

  const onPlaying = (isPlaying: boolean) => {
    isPlayingRef.current = isPlaying

    if (!isPlaying) {
      forgetStop()
    }
  }

  return {
    headFor,
    playFrom,
    isAhead,
    letGo,
    forgetStop,
    onPlaying,
    onStep,
    stepNow,
    isHeading: () => isHeadingRef.current,
    isPlaying: () => isPlayingRef.current,
  }
}

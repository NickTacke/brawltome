import type { Moment } from '@brawltome/contracts'
import { useState } from 'react'
import type { Playback } from '../stage/use-playback'
import { useOnChange } from '../use-on-change'
import type { ReviewPhase } from './review-phase'
import { holdMs, reviewPhaseOf } from './review-phase'

// so what led up to a stop is seen
export const leadInMs = 1500
const easeScale = 0.3

type Pacing = { phase: ReviewPhase; playback: Playback; index: number }
type Moves = { setIndex: (index: number) => void; setIsArriving: (isArriving: boolean) => void }

export function playInto(playback: Playback, timeMs: number) {
  playback.seek(timeMs - leadInMs)
  playback.play()
}

function useReviewPacing({ phase, playback, index }: Pacing, { setIndex, setIsArriving }: Moves) {
  useOnChange(phase.hasArrived, (hasArrived) => {
    if (!hasArrived || !phase.stop) {
      return
    }

    // a slow frame can run past the hit, so the clock is put back on it
    playback.seek(phase.stop.timeMs + holdMs)
    playback.pause()
    setIsArriving(false)
  })

  useOnChange(phase.isEasing, (isEasing) => playback.setScale(isEasing ? easeScale : 1))

  const playedOnIndex = phase.hasPlayedOn ? index : null

  useOnChange(playedOnIndex, (playedIndex) => {
    if (playedIndex === null) {
      return
    }

    setIndex(playedIndex + 1)
    setIsArriving(true)
  })
}

export function useReview(stops: Moment[], playback: Playback, isOn: boolean) {
  const [index, setIndex] = useState(0)
  const [isArriving, setIsArriving] = useState(false)
  const { timeMs, isPlaying } = playback
  const phase = reviewPhaseOf({ stops, index, isArriving, timeMs, isPlaying, isOn })

  useReviewPacing({ phase, playback, index }, { setIndex, setIsArriving })

  function goTo(target: number, from: Moment[] = stops) {
    const moment = from[target]

    if (!moment) {
      return
    }

    setIndex(target)
    setIsArriving(true)
    playInto(playback, moment.timeMs)
  }

  // the first stop still ahead, so turning the review on doesn't rewind the match
  function start(from: Moment[] = stops) {
    const ahead = from.findIndex((moment) => moment.timeMs > timeMs)

    goTo(Math.max(ahead, 0), from)
  }

  // after a manual seek, letting go of the stop headed for keeps the replay from jumping back to it
  function release(releasedMs: number) {
    setIsArriving(false)
    setIndex(stops.findLastIndex((moment) => moment.timeMs + holdMs <= releasedMs))
  }

  return {
    index,
    stop: phase.stop,
    isStopped: phase.isStopped,
    canStepBack: phase.backIndex >= 0,
    canStepOn: index + 1 < stops.length,
    goTo,
    start,
    // after scrubbing away, a step back counts from where the clock is
    step: (direction: -1 | 1) => goTo(direction === 1 ? index + 1 : phase.backIndex),
    release,
  }
}

export type Review = ReturnType<typeof useReview>

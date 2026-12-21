import type { MatchInsights, Moment, ReviewScope } from '@brawltome/contracts'
import type { ReplayViewerHandle } from '@brawltome/replay-viewer'
import { useEffect, useMemo, useRef, useState } from 'react'
import { easeMs, holdMs } from '../review/review-phase'
import { reviewChoicesOf } from '../review/review-stops'
import { leadInMs } from '../review/use-review'

// how match time maps to the viewer's steps
export type ViewerClock = { startStep: number; stepMs: number }

// heading for a stop, stopped on it, or let go of it by a seek or a pause
export type StopStatus = 'heading' | 'stopped' | 'free'

type ReviewDrive = { viewer: ReplayViewerHandle | null; clock: ViewerClock | null }

const noStops: Moment[] = []

export function stepOfTime(clock: ViewerClock, timeMs: number): number {
  return Math.round(clock.startStep + timeMs / clock.stepMs)
}

export function timeOfStep(clock: ViewerClock, step: number): number {
  return (step - clock.startStep) * clock.stepMs
}

// the stop is played into from a little before, slowed for its last stretch, and stopped just after its first hit
function useStopDrive({ viewer, clock }: ReviewDrive) {
  const [index, setIndex] = useState(-1)
  const [status, setStatusShown] = useState<StopStatus>('free')
  // handlers read it straight away, before the status shows: a seek then a play in one go must not play on
  const statusRef = useRef<StopStatus>('free')
  const ticketRef = useRef(0)

  function setStatus(next: StopStatus) {
    statusRef.current = next
    setStatusShown(next)
  }

  function headFor(target: number, moment: Moment, isFromLeadIn: boolean) {
    if (!viewer || !clock) {
      return
    }

    const ticket = ticketRef.current + 1
    const from = isFromLeadIn ? stepOfTime(clock, Math.max(moment.timeMs - leadInMs, 0)) : undefined

    ticketRef.current = ticket
    setIndex(target)
    setStatus('heading')

    void viewer.playTo(stepOfTime(clock, moment.timeMs + holdMs), { from, slowMs: easeMs }).then((result) => {
      if (ticketRef.current === ticket) {
        setStatus(result === 'arrived' ? 'stopped' : 'free')
      }
    })
  }

  function letGo(stops: Moment[], releasedMs: number) {
    ticketRef.current += 1
    setStatus('free')
    setIndex(stops.findLastIndex((moment) => moment.timeMs + holdMs <= releasedMs))
  }

  return { index, status, statusRef, headFor, letGo }
}

function useRestartOnPlayer(selectedSlot: number, restart: () => void) {
  const reviewedSlot = useRef(selectedSlot)

  useEffect(() => {
    if (reviewedSlot.current === selectedSlot) {
      return
    }

    reviewedSlot.current = selectedSlot
    restart()
  }, [selectedSlot, restart])
}

function useReviewScope(insights: MatchInsights, selectedSlot: number) {
  const [isReview, setIsReview] = useState(false)
  const [scope, setScope] = useState<ReviewScope>('key')
  const choices = useMemo(() => reviewChoicesOf(insights, selectedSlot), [insights, selectedSlot])
  const stopsOf = (key: ReviewScope) => choices.find((choice) => choice.key === key)?.stops ?? noStops

  return { isReview, setIsReview, scope, setScope, choices, stops: stopsOf(scope), stopsOf }
}

type ViewerReview = ReviewDrive & { insights: MatchInsights; selectedSlot: number }

export function useViewerReview({ insights, selectedSlot, viewer, clock }: ViewerReview) {
  const { isReview, setIsReview, scope, setScope, choices, stops, stopsOf } = useReviewScope(insights, selectedSlot)
  const drive = useStopDrive({ viewer, clock })
  const { index, status } = drive
  // after a seek away, a step back counts from where the clock is
  const backIndex = status === 'free' ? index : index - 1
  const nowMs = () => (viewer && clock ? timeOfStep(clock, viewer.getStep()) : 0)

  function goTo(target: number, from: Moment[] = stops) {
    const moment = from[target]

    if (moment) {
      drive.headFor(target, moment, true)
    }
  }

  // the first stop still ahead, so turning the review on doesn't rewind the match
  function start(from: Moment[] = stops) {
    const shownMs = nowMs()
    const ahead = from.findIndex((moment) => moment.timeMs > shownMs)

    goTo(Math.max(ahead, 0), from)
  }

  useRestartOnPlayer(selectedSlot, () => (isReview ? start() : undefined))

  // play pressed on a stop goes on to the next one, without the run-up; after the last it just plays
  function playOn(isPlaying: boolean) {
    if (!isReview || !isPlaying || drive.statusRef.current !== 'stopped') {
      return
    }

    const next = stops[index + 1]

    if (next) {
      drive.headFor(index + 1, next, false)
    } else {
      drive.letGo(stops, nowMs())
    }
  }

  return {
    isReview,
    choices,
    scope,
    stops: isReview ? stops : noStops,
    index,
    stop: isReview && status !== 'free' ? (stops[index] ?? null) : null,
    explained: isReview && status === 'stopped' ? (stops[index] ?? null) : null,
    canStepBack: backIndex >= 0,
    canStepOn: index + 1 < stops.length,
    switchMode: (toReview: boolean) => {
      setIsReview(toReview)

      if (toReview) {
        start()
      }
    },
    pickScope: (key: ReviewScope) => {
      setScope(key)
      start(stopsOf(key))
    },
    step: (direction: -1 | 1) => goTo(direction === 1 ? index + 1 : backIndex),
    replay: () => goTo(index),
    pickMarker: (id: string) => goTo(stops.findIndex((moment) => moment.key === id)),
    // a seek made by hand lets go of the stop, so the replay doesn't jump back to it
    release: (releasedMs: number) => (isReview ? drive.letGo(stops, releasedMs) : undefined),
    playOn,
    leave: () => setIsReview(false),
  }
}

export type ViewerReviewMode = ReturnType<typeof useViewerReview>

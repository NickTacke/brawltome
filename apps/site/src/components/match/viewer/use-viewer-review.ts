import type { MatchInsights, Moment, ReviewScope } from '@brawltome/contracts'
import type { ReplayViewerHandle } from '@brawltome/replay-viewer'
import { useEffect, useMemo, useRef, useState } from 'react'
import { easeMs, holdMs } from '../review/review-phase'
import { reviewChoicesOf } from '../review/review-stops'
import { leadInMs } from '../review/use-review'

// how match time maps to the viewer's steps
export type ViewerClock = { startStep: number; stepMs: number }

// heading for a stop, stopped on it, or let go of it by a seek, a pause or leaving the review
export type StopStatus = 'heading' | 'stopped' | 'free'

type ReviewDrive = { viewer: ReplayViewerHandle | null; clock: ViewerClock | null }

const noStops: Moment[] = []

export function stepOfTime(clock: ViewerClock, timeMs: number): number {
  return Math.round(clock.startStep + timeMs / clock.stepMs)
}

export function timeOfStep(clock: ViewerClock, step: number): number {
  return (step - clock.startStep) * clock.stepMs
}

// state the viewer's callbacks read at once, as they can fire several times before the page renders again
function useShownRef<Value>(initial: Value) {
  const [shown, setShown] = useState(initial)
  const ref = useRef(initial)

  function set(next: Value) {
    ref.current = next
    setShown(next)
  }

  return [shown, ref, set] as const
}

// a stop shows the hit landing. a KO no hit led to stops just before it, as the player is gone from there
function haltOf({ timeMs, hits }: Moment): number {
  return hits.length > 0 ? timeMs + holdMs : timeMs - 20
}

// a stop is played into, slowed for its last stretch and stopped just after its first hit
function useStopDrive({ viewer, clock }: ReviewDrive) {
  const [index, indexRef, setIndex] = useShownRef(-1)
  const [status, statusRef, setStatus] = useShownRef<StopStatus>('free')
  const ticketRef = useRef(0)

  function headFor(stops: Moment[], target: number, fromMs: number | undefined) {
    const moment = stops[target]

    if (!viewer || !clock || !moment) {
      return
    }

    const ticket = ticketRef.current + 1
    const from = fromMs === undefined ? undefined : stepOfTime(clock, Math.max(fromMs, 0))

    ticketRef.current = ticket
    setIndex(target)
    setStatus('heading')

    // a seek or another stop takes the ticket first, so an interruption that reaches here is a pause on the way
    void viewer.playTo(stepOfTime(clock, haltOf(moment)), { from, slowMs: easeMs }).then((result) => {
      if (ticketRef.current !== ticket) {
        return
      }

      if (result === 'arrived') {
        return setStatus('stopped')
      }

      letGo(stops, timeOfStep(clock, viewer.getStep()))
    })
  }

  // the index stays on the last stop passed, so a step back goes to it
  function letGo(stops: Moment[], atMs: number) {
    ticketRef.current += 1
    setStatus('free')
    setIndex(stops.findLastIndex((moment) => haltOf(moment) <= atMs))
  }

  // a seek to where it is ends a playTo without stopping the replay
  function cancel() {
    if (statusRef.current === 'heading' && viewer) {
      viewer.seek(viewer.getStep())
    }

    ticketRef.current += 1
    setStatus('free')
  }

  return { index, indexRef, status, statusRef, headFor, letGo, cancel }
}

function useReviewScope(insights: MatchInsights, selectedSlot: number) {
  const [isReview, isReviewRef, setIsReview] = useShownRef(false)
  const [scope, setScope] = useState<ReviewScope>('key')
  const choices = useMemo(() => reviewChoicesOf(insights, selectedSlot), [insights, selectedSlot])
  const stopsOf = (key: ReviewScope) => choices.find((choice) => choice.key === key)?.stops ?? noStops

  return { isReview, isReviewRef, setIsReview, scope, setScope, choices, stops: stopsOf(scope), stopsOf }
}

// runs when the slot or the handle changes, not on every render
function useOnArrival(
  selectedSlot: number,
  viewer: ReplayViewerHandle | null,
  onArrival: (isNewSlot: boolean) => void,
) {
  const seen = useRef({ selectedSlot, viewer })

  useEffect(() => {
    const isNewSlot = seen.current.selectedSlot !== selectedSlot
    const isNewViewer = seen.current.viewer !== viewer

    seen.current = { selectedSlot, viewer }

    if (isNewSlot || isNewViewer) {
      onArrival(isNewSlot)
    }
  }, [selectedSlot, viewer, onArrival])
}

type ViewerReview = ReviewDrive & { insights: MatchInsights; selectedSlot: number }

export function useViewerReview({ insights, selectedSlot, viewer, clock }: ViewerReview) {
  const { isReview, isReviewRef, setIsReview, scope, setScope, choices, stops, stopsOf } = useReviewScope(
    insights,
    selectedSlot,
  )

  const drive = useStopDrive({ viewer, clock })
  const isPlayingRef = useRef(false)
  const { index, status } = drive
  // after a seek away, a step back counts from where the clock is
  const backIndex = status === 'free' ? index : index - 1
  const nowMs = () => (viewer && clock ? timeOfStep(clock, viewer.getStep()) : 0)

  function goTo(target: number, from: Moment[] = stops) {
    const moment = from[target]

    if (moment) {
      drive.headFor(from, target, moment.timeMs - leadInMs)
    }
  }

  // the first stop still ahead, so turning the review on doesn't rewind the match
  function start(from: Moment[] = stops) {
    if (from.length === 0) {
      return drive.cancel()
    }

    const shownMs = nowMs()

    goTo(
      Math.max(
        from.findIndex((moment) => moment.timeMs > shownMs),
        0,
      ),
      from,
    )
  }

  // playing on heads for the next stop from where the clock is, without the run-up
  function headOn(atMs: number, fromMs: number | undefined) {
    const ahead = stops.findIndex((moment) => haltOf(moment) > atMs)

    drive.headFor(stops, ahead, fromMs)
  }

  useOnArrival(selectedSlot, viewer, (isNewSlot) => {
    if (isReviewRef.current && (isNewSlot || drive.indexRef.current < 0)) {
      start()
    }
  })

  function leave() {
    drive.cancel()
    setIsReview(false)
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
      if (!toReview) {
        return leave()
      }

      setIsReview(true)
      start()
    },
    pickScope: (key: ReviewScope) => {
      setScope(key)
      start(stopsOf(key))
    },
    goTo,
    step: (direction: -1 | 1) => goTo(direction === 1 ? index + 1 : backIndex),
    replay: () => goTo(index),
    pickMarker: (id: string) => goTo(stops.findIndex((moment) => moment.key === id)),
    // a seek by hand lets go of the stop; a replay that plays on heads for the next one from there
    release: (releasedMs: number) => {
      if (!isReviewRef.current) {
        return
      }

      drive.letGo(stops, releasedMs)

      if (isPlayingRef.current) {
        headOn(releasedMs, releasedMs)
      }
    },
    // play pressed on a stop, or after a seek or a pause, heads for the next stop
    onPlaying: (isPlaying: boolean) => {
      isPlayingRef.current = isPlaying

      if (isPlaying && isReviewRef.current && drive.statusRef.current !== 'heading') {
        headOn(nowMs(), undefined)
      }
    },
    leave,
  }
}

export type ViewerReviewMode = ReturnType<typeof useViewerReview>

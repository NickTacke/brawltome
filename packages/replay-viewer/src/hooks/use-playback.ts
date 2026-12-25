import type { Timeline } from '@brawltome/replay-core'
import { clampStep, stepMsOf } from '@brawltome/replay-core'
import type { RefObject } from 'react'
import { useCallback, useEffect, useRef } from 'react'
import type { Stretch } from '../video/stretch'
import type { PlayToOptions, PlayToResult, Target } from './play-to'
import { rateTowards, reachesTarget } from './play-to'
import { useControllable } from './use-controllable'
import { useIsomorphicLayoutEffect, useLatest } from './use-latest'

export const SPEEDS = [0.25, 0.5, 1, 1.5, 2, 4] as const

const slowest = Math.min(...SPEEDS)
const fastest = Math.max(...SPEEDS)

// clampSpeed keeps a speed between 0.25x and 4x
export function clampSpeed(speed: number): number {
  if (Number.isNaN(speed)) {
    return 1
  }

  return Math.min(Math.max(speed, slowest), fastest)
}

// nextSpeed is the next listed speed up or down from any speed, listed or not
export function nextSpeed(speed: number, direction: -1 | 1): number {
  if (direction === 1) {
    return SPEEDS.find((listed) => listed > speed) ?? fastest
  }

  return [...SPEEDS].reverse().find((listed) => listed < speed) ?? slowest
}

// speedOptions lists the speeds to choose from, with a speed the page set that isn't one of them
export function speedOptions(speed: number): number[] {
  const listed: number[] = [...SPEEDS]

  return listed.includes(speed) ? listed : [...listed, speed].sort((left, right) => left - right)
}

// a hidden tab gets no animation frames, so the first one back can come minutes later
const longestFrameMs = 100

export type PlaybackOptions = {
  timeline: Timeline
  step?: number
  defaultStep?: number
  onStepChange?: (step: number) => void
  playing?: boolean
  defaultPlaying?: boolean
  onPlayingChange?: (playing: boolean) => void
  speed?: number
  defaultSpeed?: number
  onSpeedChange?: (speed: number) => void
  loop?: boolean
  // what the timeline was made from: a new one starts again from the defaults
  resetKey?: unknown
  // the art's preload is still running: the clock stands still, however long it takes
  isLoading?: boolean
  // a part of the match to play over and over at the match's own speed, such as a clip being picked; null for none
  withinRef?: RefObject<Stretch | null>
}

export type Playback = {
  step: number
  playing: boolean
  speed: number
  // seek and stepBy give back the step they moved to
  seek: (step: number) => number
  stepBy: (steps: number) => number
  setPlaying: (playing: boolean) => void
  // gives back the first step when play at the end started the match again
  toggle: () => number | undefined
  setSpeed: (speed: number) => void
  // plays to a step and stops on it; any seek, pause or other playTo interrupts it
  playTo: (step: number, options?: PlayToOptions) => Promise<PlayToResult>
  // the frame drawing says whether the art for the shown step is still on its way; the clock waits while it is
  setWaiting: (isWaiting: boolean) => void
}

// nextStep is where the clock is after a frame: elapsed real time times the speed, wrapped or stopped at the end
export function nextStep(
  timeline: Timeline,
  step: number,
  elapsedMs: number,
  speed: number,
  loop: boolean,
): { step: number; isAtEnd: boolean } {
  const next = step + (elapsedMs * speed) / stepMsOf(timeline)

  if (next < timeline.endStep) {
    return { step: next, isAtEnd: false }
  }

  if (loop) {
    return { step: timeline.startStep + (next - timeline.endStep), isAtEnd: false }
  }

  return { step: timeline.endStep, isAtEnd: true }
}

// nextStepWithin is where the clock is after a frame while only a part of the match plays, from its start again once it
// is over or was left
export function nextStepWithin(
  timeline: Timeline,
  step: number,
  elapsedMs: number,
  { fromStep, toStep }: Stretch,
): number {
  const next = step + elapsedMs / stepMsOf(timeline)

  return next >= toStep || step < fromStep - 0.5 ? fromStep : next
}

export function useFrameLoop(isRunning: boolean, onFrame: (elapsedMs: number) => void) {
  const onFrameRef = useLatest(onFrame)

  useEffect(() => {
    if (!isRunning) {
      return
    }

    let frame = 0
    let lastMs: number | null = null

    const tick = (nowMs: number) => {
      const elapsedMs = lastMs === null ? 0 : Math.min(nowMs - lastMs, longestFrameMs)

      lastMs = nowMs
      onFrameRef.current(elapsedMs)
      frame = requestAnimationFrame(tick)
    }

    frame = requestAnimationFrame(tick)

    return () => cancelAnimationFrame(frame)
  }, [isRunning, onFrameRef])
}

// the step the clock heads for with playTo, and its promise to settle. settling it again does nothing
function usePlayTarget(resetKey: unknown) {
  const targetRef = useRef<Target | null>(null)

  const settle = useCallback((result: PlayToResult) => {
    const target = targetRef.current

    targetRef.current = null
    target?.settle(result)
  }, [])

  // a new timeline, or the viewer going away, never leaves a page waiting
  useEffect(() => () => settle('interrupted'), [resetKey, settle])

  return { targetRef, settle }
}

// the step a page shows is the one the viewer moved to, as is, or rounded as a page that keeps whole steps passes it
// back; any other is one the page moved to itself
function isOwnStep(shown: number, movedTo: number): boolean {
  return Math.abs(shown - movedTo) < 0.5 || shown === Math.round(movedTo)
}

export function usePlayback(options: PlaybackOptions): Playback {
  const { timeline, loop = false, resetKey = timeline } = options
  const defaultStep = options.defaultStep ?? timeline.startStep
  const [step, setStep] = useControllable(options.step, defaultStep, options.onStepChange, resetKey)

  const [playing, setPlayingAsked] = useControllable(
    options.playing,
    options.defaultPlaying ?? false,
    options.onPlayingChange,
    resetKey,
  )

  const [anySpeed, setAnySpeed] = useControllable(options.speed, options.defaultSpeed ?? 1, options.onSpeedChange)
  const speed = clampSpeed(anySpeed)
  const setSpeed = useCallback((next: number) => setAnySpeed(clampSpeed(next)), [setAnySpeed])
  // the step the clock counts from: the shown one, or one set since that hasn't shown yet. a controlled step only
  // moves when the page passes it back, so the clock never runs ahead of it
  const stepRef = useRef(step)
  const isStepControlled = options.step !== undefined
  const isWaitingRef = useRef(false)
  const { targetRef, settle } = usePlayTarget(resetKey)
  // the step the viewer last moved to, to tell a step the page moved by itself from one it passed back
  const movedToRef = useRef(step)

  useIsomorphicLayoutEffect(() => {
    stepRef.current = step

    if (!isOwnStep(step, movedToRef.current)) {
      settle('interrupted')
    }
  }, [step, settle])

  // a page that owns playing and pauses by itself interrupts a playTo as the viewer's own pause does
  useIsomorphicLayoutEffect(() => {
    if (!playing) {
      settle('interrupted')
    }
  }, [playing, settle])

  useIsomorphicLayoutEffect(() => {
    isWaitingRef.current = false
  }, [resetKey])

  const moveTo = useCallback(
    (target: number) => {
      if (!isStepControlled) {
        stepRef.current = target
      }

      movedToRef.current = target
      setStep(target)
    },
    [setStep, isStepControlled],
  )

  // art the shown step still waits for holds the clock: the art says when it has stopped waiting for good
  useFrameLoop(playing && !options.isLoading, (elapsedMs) => {
    if (isWaitingRef.current) {
      return
    }

    // a page that passes the step back rounded would hold the clock on the rounded step, so it counts on from the
    // step it moved to
    const from = isOwnStep(stepRef.current, movedToRef.current) ? movedToRef.current : stepRef.current
    const target = targetRef.current
    const within = options.withinRef?.current

    if (within && target === null) {
      moveTo(nextStepWithin(timeline, from, elapsedMs, within))

      return
    }

    const pace = speed * rateTowards(target, from)
    // heading for a target, the clock stops at the end instead of wrapping past it
    const next = nextStep(timeline, from, elapsedMs, pace, loop && target === null)

    // the first frame after play has no time behind it
    if (next.step === from && !next.isAtEnd) {
      return
    }

    if (reachesTarget(target, next.step)) {
      moveTo(target.step)
      setPlayingAsked(false)
      settle('arrived')

      return
    }

    moveTo(next.step)

    if (next.isAtEnd) {
      setPlayingAsked(false)
      settle('interrupted')
    }
  })

  const seek = useCallback(
    (target: number) => {
      const landed = clampStep(timeline, target)

      settle('interrupted')
      moveTo(landed)

      return landed
    },
    [timeline, moveTo, settle],
  )

  const setPlaying = useCallback(
    (isPlaying: boolean) => {
      if (!isPlaying) {
        settle('interrupted')
      }

      setPlayingAsked(isPlaying)
    },
    [setPlayingAsked, settle],
  )

  // a step forwards or back lands on a whole step, as the game draws them
  const stepBy = useCallback(
    (steps: number) => {
      setPlaying(false)

      return seek(Math.round(stepRef.current) + steps)
    },
    [seek, setPlaying],
  )

  const toggle = useCallback(() => {
    // play at the end starts the match again
    const restarted = !playing && stepRef.current >= timeline.endStep ? seek(timeline.startStep) : undefined

    setPlaying(!playing)

    return restarted
  }, [playing, timeline, seek, setPlaying])

  const playTo = useCallback(
    (to: number, playToOptions: PlayToOptions = {}) => {
      settle('interrupted')

      const askedFrom = playToOptions.from ?? stepRef.current

      if (Number.isNaN(to) || Number.isNaN(askedFrom)) {
        return Promise.resolve<PlayToResult>('interrupted')
      }

      const target = clampStep(timeline, to)
      const from = clampStep(timeline, askedFrom)

      // already there or past it: it lands on the step
      if (from >= target) {
        moveTo(target)
        setPlayingAsked(false)

        return Promise.resolve<PlayToResult>('arrived')
      }

      moveTo(from)

      const slowSteps = (playToOptions.slowMs ?? 0) / stepMsOf(timeline)

      const arrival = new Promise<PlayToResult>((resolve) => {
        targetRef.current = { step: target, slowSteps, settle: resolve }
      })

      setPlayingAsked(true)

      return arrival
    },
    [timeline, moveTo, settle, setPlayingAsked, targetRef],
  )

  const setWaiting = useCallback((isWaiting: boolean) => {
    isWaitingRef.current = isWaiting
  }, [])

  return { step, playing, speed, seek, stepBy, setPlaying, toggle, setSpeed, playTo, setWaiting }
}

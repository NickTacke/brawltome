import type { Timeline } from '@brawltome/replay-core'
import { clampStep, stepMsOf } from '@brawltome/replay-core'
import { useCallback, useEffect, useRef } from 'react'
import { useControllable } from './use-controllable'
import { useIsomorphicLayoutEffect, useLatest } from './use-latest'

export const SPEEDS = [0.25, 0.5, 1, 1.5, 2] as const

const slowest = Math.min(...SPEEDS)
const fastest = Math.max(...SPEEDS)

// clampSpeed keeps a speed between 0.25x and 2x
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

// how long the clock waits for art that isn't loaded before it plays on without it
export const longestHoldMs = 3000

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
}

export type Playback = {
  step: number
  playing: boolean
  speed: number
  seek: (step: number) => void
  stepBy: (steps: number) => void
  setPlaying: (playing: boolean) => void
  toggle: () => void
  setSpeed: (speed: number) => void
  // the frame drawing says whether the art for the shown step is still loading; the clock waits while it is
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

function useFrameLoop(isRunning: boolean, onFrame: (elapsedMs: number) => void) {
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

export function usePlayback(options: PlaybackOptions): Playback {
  const { timeline, loop = false, resetKey = timeline } = options
  const defaultStep = options.defaultStep ?? timeline.startStep
  const [step, setStep] = useControllable(options.step, defaultStep, options.onStepChange, resetKey)

  const [playing, setPlaying] = useControllable(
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
  const heldMsRef = useRef(0)
  const isWaitingRef = useRef(false)

  useIsomorphicLayoutEffect(() => {
    stepRef.current = step
  }, [step])

  useIsomorphicLayoutEffect(() => {
    heldMsRef.current = 0
    isWaitingRef.current = false
  }, [resetKey])

  useFrameLoop(playing && !options.isLoading, (elapsedMs) => {
    // once the hold runs out, art that is still missing no longer stops the clock until some art arrives
    if (!isWaitingRef.current) {
      heldMsRef.current = 0
    } else if (heldMsRef.current < longestHoldMs) {
      heldMsRef.current += elapsedMs

      return
    }

    const next = nextStep(timeline, stepRef.current, elapsedMs, speed, loop)

    // the first frame after play has no time behind it
    if (next.step === stepRef.current && !next.isAtEnd) {
      return
    }

    if (!isStepControlled) {
      stepRef.current = next.step
    }

    setStep(next.step)

    if (next.isAtEnd) {
      setPlaying(false)
    }
  })

  const seek = useCallback(
    (target: number) => {
      const clamped = clampStep(timeline, target)

      if (!isStepControlled) {
        stepRef.current = clamped
      }

      setStep(clamped)
    },
    [timeline, setStep, isStepControlled],
  )

  // a step forwards or back lands on a whole step, as the game draws them
  const stepBy = useCallback(
    (steps: number) => {
      setPlaying(false)
      seek(Math.round(stepRef.current) + steps)
    },
    [seek, setPlaying],
  )

  const toggle = useCallback(() => {
    // play at the end starts the match again
    if (!playing && stepRef.current >= timeline.endStep) {
      seek(timeline.startStep)
    }

    setPlaying(!playing)
  }, [playing, timeline, seek, setPlaying])

  const setWaiting = useCallback((isWaiting: boolean) => {
    isWaitingRef.current = isWaiting
  }, [])

  return { step, playing, speed, seek, stepBy, setPlaying, toggle, setSpeed, setWaiting }
}

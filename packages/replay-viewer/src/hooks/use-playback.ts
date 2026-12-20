import type { Timeline } from '@brawltome/replay-core'
import { clampStep, stepMsOf } from '@brawltome/replay-core'
import { useCallback, useEffect, useRef } from 'react'
import { useControllable } from './use-controllable'
import { useIsomorphicLayoutEffect, useLatest } from './use-latest'

export const SPEEDS = [0.25, 0.5, 1, 1.5, 2] as const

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

  const [speed, setSpeed] = useControllable(options.speed, options.defaultSpeed ?? 1, options.onSpeedChange)
  const stepRef = useRef(step)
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

    stepRef.current = next.step
    setStep(next.step)

    if (next.isAtEnd) {
      setPlaying(false)
    }
  })

  const seek = useCallback(
    (target: number) => {
      const clamped = clampStep(timeline, target)

      stepRef.current = clamped
      setStep(clamped)
    },
    [timeline, setStep],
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

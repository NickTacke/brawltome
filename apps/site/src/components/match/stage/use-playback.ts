import { useEffect, useRef, useState } from 'react'

export const playbackSpeeds = [0.5, 1, 2, 4]

// a hidden tab gets no animation frames, so the first one back can come minutes later
const longestFrameMs = 100

export function frameElapsedMs(nowMs: number, lastFrameMs: number | null): number {
  if (lastFrameMs === null) {
    return 0
  }

  return Math.min(nowMs - lastFrameMs, longestFrameMs)
}

// scale is the page slowing the picked speed for a moment, as a review does just before a stop
type Pace = { speed: number; scale: number }

export function advanceClockMs(currentMs: number, elapsedMs: number, pace: Pace, durationMs: number): number {
  return Math.min(currentMs + elapsedMs * pace.speed * pace.scale, durationMs)
}

export function usePlayback(durationMs: number) {
  const [timeMs, setTimeMs] = useState(0)
  const [isPlaying, setIsPlaying] = useState(false)
  const [speed, setSpeed] = useState(1)
  const [scale, setScale] = useState(1)
  // holds the clock while its frame can't be drawn yet, as a video does while it buffers
  const [isBuffering, setIsBuffering] = useState(false)
  const lastFrameMs = useRef<number | null>(null)

  useEffect(() => {
    if (!isPlaying || isBuffering) {
      return
    }

    let frame = 0

    function tick(nowMs: number) {
      const elapsedMs = frameElapsedMs(nowMs, lastFrameMs.current)

      lastFrameMs.current = nowMs
      setTimeMs((current) => advanceClockMs(current, elapsedMs, { speed, scale }, durationMs))
      frame = requestAnimationFrame(tick)
    }

    frame = requestAnimationFrame(tick)

    return () => {
      cancelAnimationFrame(frame)
      lastFrameMs.current = null
    }
  }, [isPlaying, isBuffering, speed, scale, durationMs])

  const isAtEnd = timeMs >= durationMs

  // stopping at the end ends the frame loop and lets one press play it again
  if (isPlaying && isAtEnd) {
    setIsPlaying(false)
  }

  function toggle() {
    if (!isPlaying && isAtEnd) {
      setTimeMs(0)
    }

    setIsPlaying(!isPlaying)
  }

  function seek(nextMs: number) {
    setTimeMs(Math.min(Math.max(nextMs, 0), durationMs))
  }

  return {
    timeMs,
    durationMs,
    isPlaying: isPlaying && !isAtEnd,
    speed,
    toggle,
    seek,
    setSpeed,
    setScale,
    isBuffering,
    setIsBuffering,
    play: () => setIsPlaying(true),
    pause: () => setIsPlaying(false),
  }
}

export type Playback = ReturnType<typeof usePlayback>

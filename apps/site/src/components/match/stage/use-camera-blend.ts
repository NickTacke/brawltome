import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { Camera } from './play-camera'

// changing the camera swaps the path it follows, and the two paths can be far apart at that moment. instead of
// cutting, the view glides from where it was onto the new path. a seek still cuts, as the picture changes there anyway

const blendMs = 450

// nowMs is the time of the last frame the glide drew, on the clock of performance.now()
type Blend = { from: Camera; startMs: number; nowMs: number }

// slow at both ends, so the glide neither starts nor stops with a jolt
function easeInOut(progress: number): number {
  return progress * progress * (3 - 2 * progress)
}

function clamp(value: number, low: number, high: number): number {
  return Math.min(Math.max(value, low), high)
}

function between(from: number, to: number, progress: number): number {
  return from + (to - from) * progress
}

/** A camera part of the way to another: the middle of the view moves evenly and its size by equal ratios. */
export function mixCameras(from: Camera, to: Camera, progress: number): Camera {
  const width = from.width * (to.width / from.width) ** progress
  const height = from.height * (to.height / from.height) ** progress
  const middleX = between(from.x + from.width / 2, to.x + to.width / 2, progress)
  const middleY = between(from.y + from.height / 2, to.y + to.height / 2, progress)

  return { x: middleX - width / 2, y: middleY - height / 2, width, height }
}

// the glide a frame later, or none once it has reached the new path
function advanceBlend(blend: Blend | null, frameMs: number): Blend | null {
  if (!blend || frameMs - blend.startMs >= blendMs) {
    return null
  }

  return { ...blend, nowMs: frameMs }
}

/** The camera to show: the one given, except for a short glide onto it whenever `source` changes. */
export function useCameraBlend(camera: Camera, source: string): Camera {
  const shown = useRef(camera)
  const blendSource = useRef(source)
  const [blend, setBlend] = useState<Blend | null>(null)

  const progress = blend ? (blend.nowMs - blend.startMs) / blendMs : 1
  const result = blend ? mixCameras(blend.from, camera, easeInOut(clamp(progress, 0, 1))) : camera

  // a new source starts a glide from the camera last on screen, before the new path is painted; it runs before the
  // shown camera is kept below, so it still reads the one on screen
  useLayoutEffect(() => {
    if (source === blendSource.current) {
      return
    }

    const startMs = performance.now()

    blendSource.current = source
    setBlend({ from: shown.current, startMs, nowMs: startMs })
  }, [source])

  useLayoutEffect(() => {
    shown.current = result
  }, [result])

  // a paused clock draws no new frames, so the glide asks for its own until it is done
  useEffect(() => {
    if (!blend) {
      return
    }

    const frame = requestAnimationFrame((frameMs) => setBlend((current) => advanceBlend(current, frameMs)))

    return () => cancelAnimationFrame(frame)
  }, [blend])

  return result
}

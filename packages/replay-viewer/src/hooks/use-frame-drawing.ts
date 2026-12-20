import type { CameraTrack } from '@brawltome/replay-core'
import type { RefObject } from 'react'
import { useEffect, useRef, useState } from 'react'
import type { ArtAdapter } from '../art-adapter'
import type { OverlayFrame } from '../draw/draw-frame'
import { drawFrame } from '../draw/draw-frame'
import { reportError, toError } from '../errors'
import type { Match, StockPath } from '../match'
import type { Overlays } from '../overlays'
import type { CameraMode } from '../ui/Controls'
import type { CanvasSize } from './use-canvas-size'
import { useIsomorphicLayoutEffect, useLatest } from './use-latest'
import { longestHoldMs } from './use-playback'

export type FrameDrawingOptions = {
  canvasRef: RefObject<HTMLCanvasElement | null>
  size: CanvasSize
  match: Match
  art: ArtAdapter
  step: number
  camera: CameraMode
  // the follow camera at the playback speed
  cameraTrack: CameraTrack
  overlays: Overlays
  paths: Map<number, StockPath[]> | undefined
  trailSteps: number
  drawOverlay: ((ctx: CanvasRenderingContext2D, frame: OverlayFrame) => void) | undefined
  isReady: boolean
  onWaitingChange: (isWaiting: boolean) => void
  onError: ((error: Error) => void) | undefined
}

// sizes the canvas to its box in device pixels; false when there's nothing to draw on yet
function fitCanvas(canvas: HTMLCanvasElement, size: CanvasSize): boolean {
  const width = Math.round(size.width * size.pixelRatio)
  const height = Math.round(size.height * size.pixelRatio)

  if (width === 0 || height === 0) {
    return false
  }

  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width
    canvas.height = height
  }

  return true
}

// draws the frame on every change, and again each animation frame while the art says it isn't loaded, for at most
// as long as the clock waits for it
export function useFrameDrawing(options: FrameDrawingOptions): void {
  const [retry, setRetry] = useState(0)
  const waitingSinceRef = useRef<number | null>(null)
  const { canvasRef, size, match, art, step, camera, cameraTrack, overlays, paths, trailSteps, drawOverlay } = options
  const { isReady } = options
  const onErrorRef = useLatest(options.onError)
  const reportedRef = useRef(new Set<string>())
  const { onWaitingChange } = options

  // art that arrives after the retries gave up draws the frame again
  useEffect(() => {
    if (!art.subscribe) {
      return
    }

    return art.subscribe(() => {
      waitingSinceRef.current = null
      setRetry((count) => count + 1)
    })
  }, [art])

  // a new match or art gets its own retries, and a broken draw call that throws again every frame is reported once
  // per match and art
  useIsomorphicLayoutEffect(() => {
    waitingSinceRef.current = null
    reportedRef.current = new Set()
  }, [match, art])

  useIsomorphicLayoutEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')

    if (!canvas || !ctx || !isReady || !fitCanvas(canvas, size)) {
      return
    }

    const view = camera === 'follow' ? (cameraTrack.at(step) ?? match.bounds) : match.bounds
    let isWhole = true

    const onError = (error: Error) => {
      const key = `${error.name}: ${error.message}`

      if (!reportedRef.current.has(key)) {
        reportedRef.current.add(key)
        reportError(onErrorRef.current, error)
      }
    }

    try {
      const frame = { ctx, match, art, step, view, overlays, trailSteps, paths, drawOverlay, onError }

      isWhole = drawFrame({ ...frame, width: canvas.width, height: canvas.height, pixelRatio: size.pixelRatio })
    } catch (error) {
      onError(toError(error, `draw step ${step}`))
    }

    onWaitingChange(!isWhole)

    if (isWhole) {
      waitingSinceRef.current = null

      return
    }

    waitingSinceRef.current ??= performance.now()

    if (performance.now() - waitingSinceRef.current > longestHoldMs) {
      return
    }

    const frame = requestAnimationFrame(() => setRetry((count) => count + 1))

    return () => cancelAnimationFrame(frame)
  }, [
    canvasRef,
    size,
    match,
    art,
    step,
    camera,
    cameraTrack,
    overlays,
    paths,
    trailSteps,
    drawOverlay,
    isReady,
    retry,
    onErrorRef,
    onWaitingChange,
  ])
}

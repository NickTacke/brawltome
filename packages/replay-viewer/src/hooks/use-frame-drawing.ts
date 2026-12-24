import type { CameraTrack } from '@brawltome/replay-core'
import type { RefObject } from 'react'
import { useEffect, useRef, useState } from 'react'
import type { ArtAdapter } from '../art-adapter'
import { drawFrame } from '../draw/draw-frame'
import type { OverlayFrame } from '../draw/frame'
import { reportError, toError } from '../errors'
import type { Match, StockPath } from '../match'
import { wholeStageView } from '../match'
import { prefersStill } from '../motion'
import type { Overlays } from '../overlays'
import { sidekicksFor } from '../sidekicks'
import type { CameraMode } from '../ui/Controls'
import type { CanvasSize } from './use-canvas-size'
import { useIsomorphicLayoutEffect, useLatest } from './use-latest'

export type FrameDrawingOptions = {
  canvasRef: RefObject<HTMLCanvasElement | null>
  size: CanvasSize
  match: Match
  art: ArtAdapter
  step: number
  camera: CameraMode
  // the game's camera at the playback speed
  cameraTrack: CameraTrack
  overlays: Overlays
  paths: Map<number, StockPath[]> | undefined
  trailSteps: number
  drawOverlay: ((ctx: CanvasRenderingContext2D, frame: OverlayFrame) => void) | undefined
  isReady: boolean
  // the level alone, without the match on it
  isStageOnly?: boolean
  // the players are drawn as portraits
  arePortraits?: boolean
  hasFullNames?: boolean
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

// draws the frame on every change, and again each animation frame while the art says some of it is still on its way
export function useFrameDrawing(options: FrameDrawingOptions): void {
  const [retry, setRetry] = useState(0)
  const { canvasRef, size, match, art, step, camera, cameraTrack, overlays, paths, trailSteps, drawOverlay } = options
  const { isReady, isStageOnly = false, arePortraits = false, hasFullNames = false } = options
  const onErrorRef = useLatest(options.onError)
  const reportedRef = useRef(new Set<string>())
  // read once per canvas size, since reading a computed style every frame makes the browser work out the page's
  // styles again. a resize reads it afresh, which picks up a font the page loaded late
  const fontRef = useRef<{ sizeKey: string; font: string } | null>(null)
  const { onWaitingChange } = options

  // art that says more of it has arrived draws the frame again
  useEffect(() => {
    if (!art.subscribe) {
      return
    }

    return art.subscribe(() => setRetry((count) => count + 1))
  }, [art])

  // a broken draw call that throws again every frame is reported once per match and art
  useIsomorphicLayoutEffect(() => {
    reportedRef.current = new Set()
  }, [match, art])

  useIsomorphicLayoutEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')

    if (!canvas || !ctx || !isReady || !fitCanvas(canvas, size)) {
      return
    }

    const view = camera === 'game' ? (cameraTrack.at(step) ?? match.bounds) : wholeStageView(match, overlays.stage)
    let isWhole = true

    const onError = (error: Error) => {
      const key = `${error.name}: ${error.message}`

      if (!reportedRef.current.has(key)) {
        reportedRef.current.add(key)
        reportError(onErrorRef.current, error)
      }
    }

    try {
      const sizeKey = `${canvas.width}x${canvas.height}`

      if (fontRef.current?.sizeKey !== sizeKey) {
        fontRef.current = { sizeKey, font: getComputedStyle(canvas).fontFamily }
      }

      const fontFamily = fontRef.current.font
      const frame = { ctx, match, art, step, view, overlays, trailSteps, paths, onError, fontFamily, arePortraits }
      const isShaking = overlays.shake && camera === 'game' && !isStageOnly && !prefersStill()

      const sidekickCamera = camera === 'game' ? cameraTrack : undefined

      const shown = {
        sidekicks: overlays.sidekicks ? sidekicksFor(match, sidekickCamera, overlays.stage) : undefined,
        isShaking,
        hasFullNames,
        hasPlayers: !isStageOnly,
        drawOverlay: isStageOnly ? undefined : drawOverlay,
      }

      isWhole = drawFrame({
        ...frame,
        ...shown,
        width: canvas.width,
        height: canvas.height,
        pixelRatio: size.pixelRatio,
      })
    } catch (error) {
      onError(toError(error, `draw step ${step}`))
    }

    onWaitingChange(!isWhole)

    // art that says when more of it arrives draws again then, not every frame
    if (isWhole || art.subscribe) {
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
    isStageOnly,
    arePortraits,
    hasFullNames,
    retry,
    onErrorRef,
    onWaitingChange,
  ])
}

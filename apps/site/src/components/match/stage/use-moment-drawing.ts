import { viewToCanvas } from '@brawltome/replay-player'
import type { RefObject } from 'react'
import { useLayoutEffect, useRef, useState } from 'react'
import type { DrawnMatch } from './draw-moment'
import type { Camera } from './play-camera'
import { stepAt } from './playback-timeline'
import { useStageTools } from './stage-tools'
import type { CanvasSize } from './use-canvas-size'

type MomentDrawing = {
  canvasRef: RefObject<HTMLCanvasElement | null>
  // a resize clears the canvas
  canvasSize: CanvasSize | null
  match: DrawnMatch
  camera: Camera
  timeMs: number
}

// true while some art hasn't loaded; it retries every frame until it has
export function useMomentDrawing({ canvasRef, canvasSize, match, camera, timeMs }: MomentDrawing): boolean {
  const lastWholeStep = useRef<number | null>(null)
  const { drawMoment } = useStageTools()
  const [isBuffering, setIsBuffering] = useState(false)
  const [retries, setRetries] = useState(0)

  useLayoutEffect(() => {
    const canvas = canvasRef.current

    if (!canvas) {
      return
    }

    const step = stepAt(match.timeline, timeMs)
    // the canvas covers the frame, so the camera is the view the game's bubbles go by
    const framing = { transform: viewToCanvas(camera, canvas.width, canvas.height), view: camera }
    const isWhole = drawMoment(canvas, match, step, framing, lastWholeStep.current)

    if (isWhole) {
      lastWholeStep.current = step
    }

    setIsBuffering(!isWhole)

    if (isWhole) {
      return
    }

    const frame = requestAnimationFrame(() => setRetries((current) => current + 1))

    return () => cancelAnimationFrame(frame)
  }, [canvasRef, timeMs, match, camera, canvasSize, retries, drawMoment])

  return isBuffering
}

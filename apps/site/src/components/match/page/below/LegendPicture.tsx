import { positionAt } from '@brawltome/replay-core'
import type { OverlayFrame } from '@brawltome/replay-viewer'
import { use, useEffect, useRef } from 'react'
import type { MatchReplay } from '../replay/match-replay'
import { fitToBox, REDRAW_EVERY_MS, StillsContext } from '../replay/stills'
import { facesRightAt } from './stance'

// the middle of a legend's body over its feet
const bodyMiddle = 95

type LegendPictureProps = {
  replay: MatchReplay
  slot: number
  // the moment of the match they are drawn at, as the replay draws it, without the stage
  step: number
  // the way they have to look, whichever way they looked then
  facesRight: boolean
  // how much of the stage is in the picture, around the middle of the body
  viewSize: number
  // told once the legend is in the picture, in the match's own art
  onDrawn?: () => void
}

function clearStage(ctx: CanvasRenderingContext2D): void {
  ctx.save()
  ctx.resetTransform()
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height)
  ctx.restore()
}

// a player's legend alone, as the replay draws them in this match: in the white ball when the step is in a dodge
export function LegendPicture({ replay, slot, step, facesRight, viewSize, onDrawn }: LegendPictureProps) {
  const { viewer, artState, looksChanged } = use(StillsContext)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const isTurned = facesRightAt(replay.source, slot, step) !== facesRight

  useEffect(() => {
    const canvas = canvasRef.current
    const feet = positionAt(replay.timeline, slot, step)

    if (!canvas || !viewer || !feet) {
      return
    }

    let timer: ReturnType<typeof setTimeout> | undefined
    const view = { x: feet.x - viewSize / 2, y: feet.y - bodyMiddle - viewSize / 2, width: viewSize, height: viewSize }

    const draw = () => {
      clearTimeout(timer)

      if (!fitToBox(canvas)) {
        return
      }

      let hasLegend = false

      const drawLegend = (ctx: CanvasRenderingContext2D, frame: OverlayFrame) => {
        clearStage(ctx)
        hasLegend = frame.drawPlayer(slot, step)
      }

      viewer.drawStill(canvas, { step, view, showPlayers: false, showBubbles: false, drawOverlay: drawLegend })

      if (!hasLegend) {
        timer = setTimeout(draw, REDRAW_EVERY_MS)

        return
      }

      onDrawn?.()
    }

    const observer = new ResizeObserver(draw)

    observer.observe(canvas)

    return () => {
      observer.disconnect()
      clearTimeout(timer)
    }
  }, [viewer, replay, slot, step, viewSize, onDrawn, artState, looksChanged])

  return <canvas ref={canvasRef} aria-hidden="true" className={`block size-full ${isTurned ? '-scale-x-100' : ''}`} />
}

import type { OverlayFrame } from '@brawltome/replay-viewer'
import { use, useEffect, useRef } from 'react'
import { fitToBox, REDRAW_EVERY_MS, StillsContext } from '../replay/stills'
import { useNearView } from '../replay/use-near-view'
import type { DodgeShot } from './dodge-picture'

// how much of the others is left, so the two the dodge is about are what the picture shows
const othersOpacity = 0.28

type DodgeStillProps = {
  // keep it the same between renders
  shot: DodgeShot
  // everybody in the match
  slots: number[]
}

// draws the two the dodge is about over everybody else. false while some of their art is on its way
function drawPlayers(frame: OverlayFrame, { step, slots }: DodgeShot, everybody: number[]): boolean {
  const others = everybody.filter((slot) => !slots.includes(slot))
  const faint = others.map((slot) => frame.drawPlayer(slot, step, { opacity: othersOpacity }))
  const whole = slots.toReversed().map((slot) => frame.drawPlayer(slot, step))

  return [...faint, ...whole].every(Boolean)
}

// the stage with the players of a dodge, drawn once it is near the screen and again when its size changes
export function DodgeStill({ shot, slots }: DodgeStillProps) {
  const { viewer, artState, looksChanged } = use(StillsContext)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const isNear = useNearView(canvasRef)

  useEffect(() => {
    const canvas = canvasRef.current

    if (!canvas || !viewer || !isNear) {
      return
    }

    let timer: ReturnType<typeof setTimeout> | undefined

    const draw = () => {
      clearTimeout(timer)

      const view = fitToBox(canvas) ? shot.viewFor(canvas.width / canvas.height, canvas.clientWidth) : null

      if (!view) {
        return
      }

      let hasPlayers = true

      const hasStage = viewer.drawStill(canvas, {
        step: shot.step,
        view,
        showPlayers: false,
        showBubbles: false,
        drawOverlay: (_, frame) => {
          hasPlayers = drawPlayers(frame, shot, slots)
        },
      })

      if (!hasStage || !hasPlayers) {
        timer = setTimeout(draw, REDRAW_EVERY_MS)
      }
    }

    const observer = new ResizeObserver(draw)

    observer.observe(canvas)

    return () => {
      observer.disconnect()
      clearTimeout(timer)
    }
  }, [viewer, shot, slots, isNear, artState, looksChanged])

  return <canvas ref={canvasRef} aria-hidden="true" className="block size-full" />
}

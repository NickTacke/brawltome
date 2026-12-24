import type { ArtAdapter } from '@brawltome/replay-drawing'
import { DEFAULT_OVERLAYS, drawFrame } from '@brawltome/replay-drawing'
import type { Moment } from '../picture/between-steps'
import type { Room } from '../picture/camera'
import { createCamera } from '../picture/camera'

function fit(canvas: HTMLCanvasElement, pixelRatio: number): boolean {
  const width = Math.round(canvas.clientWidth * pixelRatio)
  const height = Math.round(canvas.clientHeight * pixelRatio)

  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width
    canvas.height = height
  }

  return width > 0 && height > 0
}

// draws moments of a match on a canvas, as large as the page shows it
export function createScreen(canvas: HTMLCanvasElement, room: Room, onError: (error: Error) => void) {
  const camera = createCamera(room)
  // a drawing that fails does so every frame, and is told of once
  const told = new Set<string>()

  const tell = (error: Error) => {
    if (!told.has(error.message)) {
      told.add(error.message)
      onError(error)
    }
  }

  return {
    cut: camera.cut,
    show: (moment: Moment, art: ArtAdapter, nowMs: number) => {
      const ctx = canvas.getContext('2d')
      const pixelRatio = window.devicePixelRatio

      if (!ctx || !fit(canvas, pixelRatio)) {
        return
      }

      drawFrame({
        ctx,
        match: moment.match,
        art,
        step: moment.step,
        view: camera.at(moment, nowMs),
        width: canvas.width,
        height: canvas.height,
        pixelRatio,
        overlays: DEFAULT_OVERLAYS,
        hasBubbles: false,
        trailSteps: 0,
        paths: undefined,
        drawOverlay: undefined,
        onError: tell,
      })
    },
  }
}

export type Screen = ReturnType<typeof createScreen>

import type { StageBox } from '@brawltome/contracts'
import type { Rect } from '@brawltome/replay-player'
import { createContext, useContext } from 'react'
import type { DrawnBodies } from './body-ring'

// the game cuts camera bounds wider or taller than its screen to the screen's shape and pans inside them

// the game's 1920 by 1080 screen
export const frameAspect = 16 / 9

// level units, always the frame's shape
export type Camera = Rect

// a rectangle of another shape gets extra level on its short side
export function cameraOn(rect: Rect): Camera {
  const width = Math.max(rect.width, rect.height * frameAspect)
  const height = width / frameAspect

  return { x: rect.x - (width - rect.width) / 2, y: rect.y - (height - rect.height) / 2, width, height }
}

// shows past the camera bounds on the short side instead of cutting them like the game's first window does, so a
// tall level's bottom or a wide level's sides stay in view
export function fixedCamera(box: StageBox): Camera {
  return cameraOn({ x: box.minX, y: box.minY, width: box.width, height: box.height })
}

// shares of the frame
export function boxInFrame(box: StageBox, camera: Camera): Rect {
  return {
    x: (box.minX - camera.x) / camera.width,
    y: (box.minY - camera.y) / camera.height,
    width: box.width / camera.width,
    height: box.height / camera.height,
  }
}

// from shares of the stage box to shares of the frame
export function inFrame<Spot extends { x: number; y: number }>(spot: Spot, box: StageBox, camera: Camera): Spot {
  const place = boxInFrame(box, camera)

  return { ...spot, x: place.x + spot.x * place.width, y: place.y + spot.y * place.height }
}

// share of the frame's width
export function unitInFrame(camera: Camera): number {
  return 1 / camera.width
}

export type StageView = { bodies: DrawnBodies; camera: Camera }

const noBox: StageBox = { minX: 0, minY: 0, width: frameAspect, height: 1 }

const noStage: StageView = { bodies: { box: noBox, areLegends: false }, camera: fixedCamera(noBox) }

export const StageViewContext = createContext<StageView>(noStage)

export function useStageView(): StageView {
  return useContext(StageViewContext)
}

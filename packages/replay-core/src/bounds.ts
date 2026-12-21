// the camera needs the level's camera bounds. until the api's stage is read into Timeline.stage, a timeline without a
// stage from elsewhere has its bounds guessed from where the players went while in play. no Node APIs
import { CAMERA } from './camera.ts'
import type { Rect } from './geometry.ts'
import { pathBetween } from './path.ts'
import type { Timeline } from './timeline.ts'

function extentOf(timeline: Timeline): Rect | undefined {
  let left = Infinity
  let top = Infinity
  let right = -Infinity
  let bottom = -Infinity

  for (const slot of Object.keys(timeline.state)) {
    for (const run of pathBetween(timeline, Number(slot), timeline.startStep, timeline.endStep)) {
      for (const point of run) {
        left = Math.min(left, point.x)
        right = Math.max(right, point.x)
        top = Math.min(top, point.y)
        bottom = Math.max(bottom, point.y)
      }
    }
  }

  if (left > right) {
    return undefined
  }

  return { x: left, y: top, width: right - left, height: bottom - top }
}

// grows a rectangle about its middle to at least a size
function atLeast(rect: Rect, width: number, height: number): Rect {
  const grownWidth = Math.max(rect.width, width)
  const grownHeight = Math.max(rect.height, height)

  return {
    x: rect.x - (grownWidth - rect.width) / 2,
    y: rect.y - (grownHeight - rect.height) / 2,
    width: grownWidth,
    height: grownHeight,
  }
}

// cameraBoundsOf is the level's camera bounds when the timeline has them, else the players' reach in play with the
// camera's room about each player around it, at least the camera's least view
export function cameraBoundsOf(timeline: Timeline): Rect {
  if (timeline.stage) {
    return timeline.stage.cameraBounds
  }

  const extent = extentOf(timeline) ?? { x: 0, y: 0, width: 0, height: 0 }

  const padded = {
    x: extent.x - CAMERA.roomX,
    y: extent.y + CAMERA.aimY - CAMERA.roomY,
    width: extent.width + CAMERA.roomX * 2,
    height: extent.height + CAMERA.roomY * 2,
  }

  return atLeast(padded, CAMERA.minWidth, CAMERA.minHeight)
}

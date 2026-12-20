import type { Matrix, Rect, Replay, Timeline } from '@brawltome/replay-player'
import { bubblesBySlot, drawObject, drawPlayer, intoBubble, objectsAt, poseAt } from '@brawltome/replay-player'
import { drawBubbles } from './offscreen-bubbles'

// a jump further than this from the last whole frame stops holding it
const heldFrameSteps = 30

export type DrawnMatch = { replay: Replay; timeline: Timeline }

// transform maps to the canvas's pixels
export type Framing = { transform: Matrix; view: Rect }

// objects marked behind go under the players, the rest over them, then the bubbles of players out of view; false when
// some art hasn't loaded yet
function drawStep(context: CanvasRenderingContext2D, match: DrawnMatch, step: number, framing: Framing): boolean {
  const { replay, timeline } = match
  const { transform } = framing
  const objectFrames = (index: number) => replay.objects?.animations.frameCount(index) ?? 0
  const objects = replay.objects ? objectsAt(timeline, step, objectFrames) : []
  const bubbles = bubblesBySlot(timeline, framing.view, step)
  let isWhole = true

  for (const object of objects) {
    if (object.behind) {
      isWhole = drawObject(context, replay, object, transform) && isWhole
    }
  }

  for (const [slot, player] of replay.players) {
    const pose = poseAt(timeline, slot, step, (index) => player.animations.frameCount(index))

    if (pose) {
      isWhole = drawPlayer(context, replay, player, intoBubble(pose, bubbles.get(slot)), transform) && isWhole
    }
  }

  for (const object of objects) {
    if (!object.behind) {
      isWhole = drawObject(context, replay, object, transform) && isWhole
    }
  }

  return drawBubbles(context, replay, bubbles.values(), transform) && isWhole
}

// holds the last whole frame while art loads, so a legend never blinks out; after a jump there is none to hold
export function drawMoment(
  canvas: HTMLCanvasElement,
  match: DrawnMatch,
  step: number,
  framing: Framing,
  lastWholeStep: number | null,
): boolean {
  const context = canvas.getContext('2d')

  if (!context) {
    return true
  }

  context.clearRect(0, 0, canvas.width, canvas.height)

  const isWhole = drawStep(context, match, step, framing)

  if (isWhole || lastWholeStep === null || Math.abs(lastWholeStep - step) > heldFrameSteps) {
    return isWhole
  }

  context.clearRect(0, 0, canvas.width, canvas.height)
  drawStep(context, match, lastWholeStep, framing)

  return false
}

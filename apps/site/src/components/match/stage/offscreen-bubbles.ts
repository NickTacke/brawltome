import type { Bubble, Matrix, ObjectPose, Replay } from '@brawltome/replay-player'
import { bubbleMatrix, drawObject } from '@brawltome/replay-player'

// the game draws no second view of a player out of view: it moves their own sprite into the bubble at the world's
// scale and draws the bubble's art over it

// its animation comes after the timeline's own objects'
export function bubblePose(bubble: Bubble, animationIndex: number): ObjectPose {
  return {
    index: -1,
    animationIndex,
    look: '-',
    frame: 0,
    matrix: bubbleMatrix(bubble),
    alpha: bubble.alpha,
    behind: false,
    owner: null,
  }
}

// over everything, as the game's UI layer is; an export made before the bubble art existed draws none
export function drawBubbles(
  context: CanvasRenderingContext2D,
  replay: Replay,
  bubbles: Iterable<Bubble>,
  levelToCanvas: Matrix,
): boolean {
  const animationIndex = replay.manifest.offscreenBubble

  if (animationIndex === undefined) {
    return true
  }

  let isWhole = true

  for (const bubble of bubbles) {
    isWhole = drawObject(context, replay, bubblePose(bubble, animationIndex), levelToCanvas) && isWhole
  }

  return isWhole
}

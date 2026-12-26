// a sidekick, drawn from the match's objects as it is one of them. the one that flies across the stage leaves two
// trails, which go with it and are animations of their own
import type { Replay } from '@brawltome/replay-art'
import { drawObject } from '@brawltome/replay-art'
import type { Matrix, ObjectPose } from '@brawltome/replay-core'
import { multiply } from '@brawltome/replay-core'
import type { SidekickDrawing } from '../art-adapter'
import type { ArtAnimations } from './poses'
import { animationIndexOf, animationKey } from './poses'

// where the game hangs the trails on it, in its own units
const TRAIL_PLACES = { over: [-94.2, -222.35], under: [-2.2, -208.3] } as const

// the game starts them on its second step, plays every animation at 24 frames a second, and starts a trail over from
// its first frame on the step after its last
const TRAIL = { fromStep: 1, framesPerStep: 0.384 }

const poseOf = (animationIndex: number, frame: number, matrix: Matrix): ObjectPose => ({
  index: -1,
  animationIndex,
  look: '-',
  frame,
  matrix,
  alpha: 1,
  behind: false,
  owner: null,
})

function trailPose(replay: Replay, drawing: SidekickDrawing, trail: keyof typeof TRAIL_PLACES): ObjectPose[] {
  const animationIndex = replay.manifest.sidekickTrails?.[trail]
  const steps = drawing.stepsInState - TRAIL.fromStep

  if (animationIndex === undefined || drawing.state !== 'passing' || steps < 0) {
    return []
  }

  const [x, y] = TRAIL_PLACES[trail]
  // none while the trail is on its way
  const count = replay.objects?.animations.frameCount(animationIndex) || 1
  const stepsPerRound = Math.ceil(count / TRAIL.framesPerStep)
  const frame = Math.floor((steps % stepsPerRound) * TRAIL.framesPerStep)

  return [poseOf(animationIndex, frame, multiply(drawing.matrix, [1, 0, 0, 1, x, y]))]
}

// hasSidekickArt says whether an export has the art of a sidekick at all, as one from before they were drawn has none
export const hasSidekickArt = (animations: ArtAnimations, drawing: SidekickDrawing) =>
  animations.byName.has(animationKey(drawing.animation))

// drawSidekick draws one with its trails, and says whether all of its art is there
export function drawSidekick(
  ctx: CanvasRenderingContext2D,
  replay: Replay,
  animations: ArtAnimations,
  drawing: SidekickDrawing,
  levelToCanvas: Matrix,
): boolean {
  const body: ObjectPose = {
    ...poseOf(animationIndexOf(animations, drawing.animation), drawing.animation.frame, drawing.matrix),
    look: drawing.look ? String(drawing.look.index) : '-',
    tint: drawing.tint,
  }

  const poses = [...trailPose(replay, drawing, 'under'), body, ...trailPose(replay, drawing, 'over')]

  return poses.map((pose) => drawObject(ctx, replay, pose, levelToCanvas)).every(Boolean)
}

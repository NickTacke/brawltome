import type { SidekickLayer, SidekickPose } from '@brawltome/replay-core'
import type { SidekickDrawing } from '../art-adapter'
import type { Frame } from './frame'
import { frameCounter, inLevel, lookOf } from './frame'

// sidekicksIn is the sidekicks a frame shows, in every layer; none for art that has no drawing of them
export function sidekicksIn(frame: Frame): SidekickPose[] {
  const { art, sidekicks, step, view, hasPlayers } = frame

  if (!sidekicks || !art.drawSidekick || hasPlayers === false) {
    return []
  }

  return sidekicks.at(step, view, frameCounter(frame, 'object'))
}

function sidekickDrawing(frame: Frame, pose: SidekickPose): SidekickDrawing | undefined {
  const { match, step, scale } = frame
  const sidekick = match.timeline.sidekicks?.find(({ slot }) => slot === pose.slot)
  const [animationClass, name] = match.timeline.objectAnimations?.[pose.animationIndex] ?? ['', '']

  if (!sidekick) {
    return undefined
  }

  return {
    slot: pose.slot,
    color: match.colors.get(pose.slot) ?? '#888888',
    state: pose.state,
    stepsInState: pose.stepsInState,
    animation: { index: pose.animationIndex, class: animationClass, name, frame: pose.frame },
    file: sidekick.file,
    className: sidekick.class,
    look: lookOf(match.source.objectLooks, sidekick.look),
    matrix: pose.matrix,
    tint: pose.tint,
    scale,
    step,
  }
}

// drawSidekicks draws those of one layer. false while some of their art is loading
export function drawSidekicks(frame: Frame, poses: SidekickPose[], layer: SidekickLayer): boolean {
  let isWhole = true

  for (const pose of poses.filter((shown) => shown.layer === layer)) {
    const drawing = sidekickDrawing(frame, pose)

    if (drawing) {
      const what = `the sidekick of player ${pose.slot}`

      isWhole = inLevel(frame, what, () => frame.art.drawSidekick?.(frame.ctx, drawing)) && isWhole
    }
  }

  return isWhole
}

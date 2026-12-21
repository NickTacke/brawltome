import type { Capsule, Timeline } from '@brawltome/replay-core'
import type { Swings } from '../replay/swings'

type HitboxPart = [part: number, x: number, y: number, halfWidth: number, halfHeight: number]

const lineSamples = 8

// measured to the box round a hitbox, though the game tests the capsule inside it: at most its corner too near
function gapToBox({ fromX, fromY, toX, toY, radius }: Capsule, part: HitboxPart): number {
  const [, boxX, boxY, halfWidth, halfHeight] = part
  let nearest = Number.POSITIVE_INFINITY

  for (let sample = 0; sample <= lineSamples; sample += 1) {
    const share = sample / lineSamples
    const outsideX = Math.max(0, Math.abs(fromX + (toX - fromX) * share - boxX) - halfWidth)
    const outsideY = Math.max(0, Math.abs(fromY + (toY - fromY) * share - boxY) - halfHeight)

    nearest = Math.min(nearest, Math.hypot(outsideX, outsideY))
  }

  return Math.max(0, nearest - radius)
}

type Swung = { player: number; step: number; endStep: number }

export type Tested = { step: number; parts: HitboxPart[] }

// the steps the game tested a swing's hitboxes, in order
export function testedSteps({ timeline }: Swings, { player, step, endStep }: Swung): Tested[] {
  const runs = (timeline.hitboxes ?? []).filter(
    (run) => run.player === player && run.from >= step && run.from < endStep,
  )

  return runs
    .flatMap((run) => run.steps.map((parts, offset) => ({ step: run.from + offset, parts })))
    .filter(({ parts }) => parts.length > 0)
    .toSorted((left, right) => left.step - right.step)
}

// how near a swing came to a player, in level units: the smallest gap between a hitbox and their hurtbox. null when
// the game tested the two together on none of the steps
export function reachOf(hurtboxes: Timeline['hurtboxes'], target: number, tested: Tested[]): number | null {
  const track = hurtboxes?.[String(target)]

  const gaps = tested.flatMap(({ step, parts }) => {
    const capsule = track?.capsules[step - track.from]

    return capsule ? parts.map((part) => gapToBox(capsule, part)) : []
  })

  return gaps.length > 0 ? Math.min(...gaps) : null
}

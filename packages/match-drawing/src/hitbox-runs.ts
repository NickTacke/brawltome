import type { ReplayHitboxRun } from '@brawltome/replay-core'

// one part of a move at a step: its middle and half its width and height, in level units
export type HitboxPart = { slot: number; x: number; y: number; radiusX: number; radiusY: number }

// hitboxPartsAt is every part of every move out at a step. a run covers the steps from its first, one entry each
export function hitboxPartsAt(runs: ReplayHitboxRun[], step: number): HitboxPart[] {
  const whole = Math.floor(step)
  const parts: HitboxPart[] = []

  for (const run of runs) {
    const atStep = run.steps[whole - run.from]

    for (const [, x, y, radiusX, radiusY] of atStep ?? []) {
      parts.push({ slot: run.player, x, y, radiusX, radiusY })
    }
  }

  return parts
}

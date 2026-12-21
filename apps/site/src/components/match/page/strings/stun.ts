import type { ReplayTimelineInput } from '@brawltome/replay-core'
import { valueAt } from '@brawltome/replay-core'

// a dodge takes two steps to start, so a hit this soon after the stun ended still left the target nothing to do
export const trueLinkSteps = 2

function hitstunOf(timeline: ReplayTimelineInput, slot: number): Array<[number, boolean]> {
  return timeline.state.find((state) => state.slot === slot)?.hitstun ?? []
}

export function isStunnedAt(timeline: ReplayTimelineInput, slot: number, step: number): boolean {
  return valueAt(hitstunOf(timeline, slot), step) ?? false
}

// the first step after a hit the target is out of hitstun and can act; the hit's own step when it stunned nobody
export function canActStepAfter(timeline: ReplayTimelineInput, target: number, hitStep: number): number {
  const wasStunned = isStunnedAt(timeline, target, hitStep) || isStunnedAt(timeline, target, hitStep + 1)

  if (!wasStunned) {
    return hitStep
  }

  const freed = hitstunOf(timeline, target).find(([step, isStunned]) => step > hitStep && !isStunned)

  return freed?.[0] ?? Number.POSITIVE_INFINITY
}

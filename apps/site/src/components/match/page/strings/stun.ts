import type { ReplayTimelineInput } from '@brawltome/replay-core'

// a dodge takes two steps to start, so a hit this soon after the stun ended still left the target nothing to do
export const trueLinkSteps = 2

function hitstunOf(timeline: ReplayTimelineInput, slot: number): Array<[number, boolean]> {
  return timeline.state.find((state) => state.slot === slot)?.hitstun ?? []
}

// whether a player had no way out of the second of two hits: the stun of the first was still on, or had only just
// ended. a hit can stun again before it is counted, as a thrown weapon does, so what counts is when the stun last ended
// since the first, as in the insights
export function isTrueLink(timeline: ReplayTimelineInput, slot: number, previousStep: number, step: number): boolean {
  const ended = hitstunOf(timeline, slot).findLast(
    ([changedStep, isStunned]) => !isStunned && changedStep > previousStep && changedStep <= step,
  )

  return ended === undefined || step - ended[0] <= trueLinkSteps
}

function isStunnedAt(timeline: ReplayTimelineInput, slot: number, step: number): boolean {
  return hitstunOf(timeline, slot).findLast(([changedStep]) => changedStep <= step)?.[1] ?? false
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

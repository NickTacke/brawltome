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

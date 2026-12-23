// which player covers which where two of them share a spot. no Node APIs
import { slotsOf } from './state.ts'
import { lastAt } from './steps.ts'
import type { Timeline } from './timeline.ts'

// the game puts a player over all the others each time they pick up a weapon or lose the one they hold
export function slotsBackToFront(timeline: Pick<Timeline, 'state'>, step: number): number[] {
  const onTopSince = (slot: number) => {
    const weapons = timeline.state[String(slot)]?.weapon ?? []
    const index = lastAt(weapons, step)

    return index < 0 ? 0 : weapons[index][0]
  }

  return slotsOf(timeline).sort((left, right) => onTopSince(left) - onTopSince(right))
}

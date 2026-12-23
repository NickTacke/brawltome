// the screen shake: how far a hard hit or a ko moves the level at a step. no Node APIs
import { randomOf } from './random.ts'
import { lastAt } from './steps.ts'
import type { Timeline } from './timeline.ts'

// 1920ths of the shown frame's width, as the game counts them, x to the right and y down
export type Shake = { x: number; y: number }

// each shake listed ends later than the ones before it, so the last one started is the one still going
function shakeEndOf(shakes: Array<[number, number]>, step: number): number | undefined {
  const index = lastAt(shakes, step)

  if (index < 0) {
    return undefined
  }

  const [from, strength] = shakes[index]

  return from + strength
}

// shakeAt is where the game moves the level at a step, or undefined while the screen is still. the game picks a new
// direction at random each time it draws; here a step always has the same one, so a paused match stays still
export function shakeAt(timeline: Pick<Timeline, 'shakes'>, step: number): Shake | undefined {
  const wholeStep = Math.floor(step)
  const end = shakeEndOf(timeline.shakes ?? [], wholeStep)

  if (end === undefined || wholeStep > end) {
    return undefined
  }

  // one for each step left, and one more on the last
  const length = end - wholeStep + 1
  const angle = randomOf(wholeStep) * 2 * Math.PI

  return { x: Math.cos(angle) * length, y: Math.sin(angle) * length }
}

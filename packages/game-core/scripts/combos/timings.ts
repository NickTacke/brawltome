// every timing of a combo that lands on an opponent who stands, and which of them forgives the most
import type { Game, Input } from '../../src'
import { leastGapOf, OPENER_AT } from './pressing'
import type { Outcome, Tried } from './trying'
import { tryOnce } from './trying'

// the game keeps a press for three steps, but a dodge with a direction for ten. an input that isn't out by then never
// comes
const keptSteps = (input: Input) => (input === 'chase dodge' ? 10 : 3)

// all of them, or only those that begin with these presses
export function landingTimings(game: Game, tried: Tried, begun: number[] = [OPENER_AT]): number[][] {
  const landing: number[][] = []

  // with these inputs pressed, every step the rest can be pressed on. gives the outcome of the latest
  const pressRest = (at: number[]): Outcome => {
    const index = at.length

    if (index === tried.inputs.length) {
      const outcome = tryOnce(game, tried, at)

      if (outcome.isTrue) {
        landing.push(at)
      }

      return outcome
    }

    let step = at[index - 1] + leastGapOf(tried.inputs, index)
    let outcome = pressRest([...at, step])

    // whether an input before this one never comes out
    const isLost = () => {
      const missing = outcome.inputsOut

      return missing > 0 && missing < index && step - at[missing] > keptSteps(tried.inputs[missing])
    }

    // pressed after it was settled, later presses change nothing
    while (outcome.endedAt >= step && !isLost()) {
      step++
      outcome = pressRest([...at, step])
    }

    return outcome
  }

  pressRest(begun)

  return landing
}

const gapsOf = (at: number[]) => at.slice(1).map((step, index) => step - at[index])

function isWithin(one: number[], other: number[], steps: number): boolean {
  const gaps = gapsOf(other)

  return gapsOf(one).every((gap, index) => Math.abs(gap - gaps[index]) <= steps)
}

// the one with the most others around it first, as it forgives the most
export function safestFirst(timings: number[][]): number[][] {
  const around = (at: number[], steps: number) => timings.filter((other) => isWithin(at, other, steps)).length
  const ranked = timings.map((at) => ({ at, near: around(at, 1), wide: around(at, 2) }))

  return ranked.sort((one, other) => other.near - one.near || other.wide - one.wide).map(({ at }) => at)
}

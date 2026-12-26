// how a combo is pressed, the same for every timing, so its windows mean something: a button stays down for three steps,
// a direction pressed with it until the next press, and the last one until the end. the opener's own direction goes with
// its button
import type { Input, Press } from '../../src'
import { buttonsOf, mainButtonOf } from '../../src'
import { bitsOf } from '../../src/buttons'
import { isDirection } from '../../src/internal'

// time enough to see the two of them stand there
export const OPENER_AT = 24
export const BUTTON_STEPS = 3

// an input as a combo's file has it. the directions stay longer than `until`, by the rule above
export type WrittenPress = { at: number; until: number; buttons: number }

export const writtenPressesOf = (inputs: Input[], at: number[]): WrittenPress[] =>
  inputs.map((input, index) => ({
    at: at[index],
    until: at[index] + BUTTON_STEPS,
    buttons: bitsOf(buttonsOf(input), true),
  }))

function directionUntil(at: number[], index: number): number {
  if (index === 0) {
    return at[index] + BUTTON_STEPS
  }

  // pressed on the same step as the next one it still counts for that step
  return Math.max(at[index] + 1, at[index + 1] ?? Number.POSITIVE_INFINITY)
}

export function pressesOf(inputs: Input[], at: number[]): Press[] {
  return inputs.flatMap((input, index): Press[] => [
    { buttons: [mainButtonOf(input)], at: at[index], until: at[index] + BUTTON_STEPS },
    { buttons: buttonsOf(input).filter(isDirection), at: at[index], until: directionUntil(at, index) },
  ])
}

// how soon after the press before it an input can be pressed: the same button has to go up first
export function leastGapOf(inputs: Input[], index: number): number {
  return mainButtonOf(inputs[index]) === mainButtonOf(inputs[index - 1]) ? BUTTON_STEPS + 1 : 0
}

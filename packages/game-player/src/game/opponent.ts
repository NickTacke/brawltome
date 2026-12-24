import { BUTTON_BITS } from '../input/buttons'

export const OPPONENTS = ['stands', 'dodges out', 'jumps out', 'walks about'] as const
export type Opponent = (typeof OPPONENTS)[number]

const { up, down, left, right, jump, dodge } = BUTTON_BITS
const ways = [0, up, down, left, right, up | left, up | right]
const stepsEachWay = 40

export type Moment = { step: number; wasJustHit: boolean }

// what the other player holds at a step
export function createOpponent(random: () => number = Math.random) {
  let way = right

  return {
    // a new way out of the next string
    turn: () => {
      way = ways[Math.floor(random() * ways.length)]
    },
    held: (opponent: Opponent, { step, wasJustHit }: Moment): number => {
      if (opponent === 'walks about') {
        return Math.floor(step / stepsEachWay) % 2 ? left : right
      }

      if (opponent === 'stands' || !wasJustHit) {
        return 0
      }

      // pressed again and again from in the stun, so it is out on the first step it can be
      const isDown = step % 2 === 0

      if (opponent === 'dodges out') {
        return isDown ? way | dodge : way
      }

      const side = way & (left | right)

      return isDown ? side | jump : side
    },
  }
}

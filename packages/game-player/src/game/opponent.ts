import type { Button } from '@brawltome/game-core'

export const OPPONENTS = ['stands', 'dodges out', 'jumps out', 'walks about'] as const
export type Opponent = (typeof OPPONENTS)[number]

const ways: Button[][] = [[], ['up'], ['down'], ['left'], ['right'], ['up', 'left'], ['up', 'right']]
const stepsEachWay = 40
const isSideways = (button: Button) => button === 'left' || button === 'right'

export type OpponentStep = { step: number; wasJustHit: boolean }

// what the other player holds at a step
export function createOpponent(random: () => number = Math.random) {
  let way: Button[] = ['right']

  return {
    // a new way out of the next string
    turn: () => {
      way = ways[Math.floor(random() * ways.length)]
    },
    held: (opponent: Opponent, { step, wasJustHit }: OpponentStep): Button[] => {
      if (opponent === 'walks about') {
        return [Math.floor(step / stepsEachWay) % 2 ? 'left' : 'right']
      }

      if (opponent === 'stands' || !wasJustHit) {
        return []
      }

      // pressed again and again from in the stun, so it is out on the first step it can be
      const isDown = step % 2 === 0

      if (opponent === 'dodges out') {
        return isDown ? [...way, 'dodge'] : way
      }

      const side = way.filter(isSideways)

      return isDown ? [...side, 'jump'] : side
    },
  }
}

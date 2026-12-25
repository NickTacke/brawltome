import type { GameEvent } from '@brawltome/game-core'
import { moveNotation } from '@brawltome/replay-core'

const isAttack = (event: GameEvent) => event.type === 'attack'

function inputOf(event: GameEvent): string {
  if (isAttack(event)) {
    return moveNotation(event.move ?? '')
  }

  return event.type === 'dodge' ? 'chase dodge' : event.type
}

// a jump and the attack out of it can be of one step, told of in any order
const inOrder = (one: GameEvent, other: GameEvent) =>
  one.step - other.step || Number(isAttack(one)) - Number(isAttack(other))

// how far into a combo's inputs the player is, by what the game says they did
export function createProgress(inputs: string[]) {
  let done = 0

  return {
    clear: () => {
      done = 0
    },
    read: (events: GameEvent[]): number => {
      const own = events.filter((event) => event.player === 1).sort(inOrder)

      for (const event of own) {
        if (inputOf(event) === inputs[done]) {
          done++
        }
      }

      return done
    },
  }
}

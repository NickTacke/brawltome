import type { GameEvent } from '@brawltome/game-core'
import { cameOut } from '@brawltome/game-core'
import { inOrder } from '@brawltome/game-core/internal'

// how far into a combo's inputs the player is, by what the game says they did
export function createProgress(inputs: string[]) {
  let done = 0

  return {
    clear: () => {
      done = 0
    },
    read: (events: GameEvent[]): number => {
      for (const event of events.toSorted(inOrder)) {
        if (done < inputs.length && cameOut(event, inputs[done])) {
          done++
        } else if (inputs.length > 0 && cameOut(event, inputs[0])) {
          // they missed and begin anew
          done = 1
        }
      }

      return done
    },
  }
}

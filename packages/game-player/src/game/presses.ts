// what the player holds at each step of the game. pictures and steps don't come at the same times, so a press shorter than
// a step still counts for one, and a button let go and pressed again between two steps is up for one first
import type { Button } from '@brawltome/game-core'
import type { Held } from './messages'

// for these only being held counts, and one that is up for a step would turn a side air into a neutral one
const directions = new Set<Button>(['up', 'down', 'left', 'right'])

export function createPresses() {
  // pressed since the last step that had them
  const pressed = new Set<Button>()
  let before: readonly Button[] = []
  let given: readonly Button[] = []

  return {
    see: ({ buttons, tapped }: Held) => {
      const isNew = (button: Button) => !before.includes(button)

      for (const button of [...tapped, ...buttons.filter(isNew)]) {
        pressed.add(button)
      }

      before = buttons
    },
    next: (): readonly Button[] => {
      const isPressedAgain = (button: Button) =>
        pressed.has(button) && given.includes(button) && !directions.has(button)

      // everything new waits for that one step, so what was pressed together stays together
      if (given.some(isPressedAgain)) {
        given = given.filter((button) => !isPressedAgain(button))
      } else {
        given = [...new Set([...before, ...pressed])]
        pressed.clear()
      }

      return given
    },
    clear: () => {
      pressed.clear()
      given = []
    },
  }
}

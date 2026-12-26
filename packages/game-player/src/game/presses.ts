// what the player holds at each step of the game. pictures and steps don't come at the same times, so a press shorter than
// a step still counts for one, and a button let go and pressed again between two steps is up for one first
import type { Button } from '@brawltome/game-core'
import { isDirection } from '@brawltome/game-core/internal'
import type { Held } from './messages'

export function createPresses() {
  // pressed since the last step that had them
  const pressed = new Set<Button>()
  let before: readonly Button[] = []
  let given: readonly Button[] = []
  // of those, the ones that went down on that step
  let down: Button[] = []

  return {
    see: ({ buttons, tapped }: Held) => {
      const isNew = (button: Button) => !before.includes(button)

      for (const button of [...tapped, ...buttons.filter(isNew)]) {
        pressed.add(button)
      }

      before = buttons
    },
    next: (): readonly Button[] => {
      // of a direction only being held counts, and one that is up for a step would turn a side air into a neutral one
      const isPressedAgain = (button: Button) => pressed.has(button) && given.includes(button) && !isDirection(button)

      const last = given

      // everything new waits for that one step, so what was pressed together stays together
      if (given.some(isPressedAgain)) {
        given = given.filter((button) => !isPressedAgain(button))
      } else {
        given = [...new Set([...before, ...pressed])]
        pressed.clear()
      }

      down = given.filter((button) => !last.includes(button) && !isDirection(button))

      return given
    },
    // the buttons that went into the game with the last step, whether it does something with them or not. a direction
    // alone is none
    down: (): Button[] => down,
    clear: () => {
      pressed.clear()
      given = []
      down = []
    },
  }
}

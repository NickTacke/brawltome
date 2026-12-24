// what the player holds on a keyboard or a controller, as the game's own bits
import type { Button, Keys } from './buttons'
import { BUTTON_BITS, BUTTONS, NEUTRAL_FIRST_BIT } from './buttons'

export type InputSettings = { keys: Keys; isNeutralFirst: boolean }

// these work next to the player's own keys
const spareKeys: Partial<Record<string, Button>> = {
  ArrowLeft: 'left',
  ArrowRight: 'right',
  ArrowUp: 'up',
  ArrowDown: 'down',
  KeyC: 'light',
  KeyX: 'heavy',
  KeyZ: 'dodge',
  ShiftRight: 'dodge',
}

// the standard gamepad's numbers
const padButtons: Array<[number, Button]> = [
  [0, 'jump'],
  [2, 'light'],
  [3, 'heavy'],
  [6, 'dodge'],
  [7, 'dodge'],
  [12, 'up'],
  [13, 'down'],
  [14, 'left'],
  [15, 'right'],
]

const stickDeadZone = 0.5

function pressedOn(pad: Gamepad): Button[] {
  const [x = 0, y = 0] = pad.axes
  const pressed = padButtons.filter(([index]) => pad.buttons[index]?.pressed).map(([, button]) => button)

  if (Math.abs(x) > stickDeadZone) {
    pressed.push(x < 0 ? 'left' : 'right')
  }

  if (Math.abs(y) > stickDeadZone) {
    pressed.push(y < 0 ? 'up' : 'down')
  }

  return pressed
}

function bitsOf(held: Set<Button>, isNeutralFirst: boolean): number {
  const isNeutralWanted = isNeutralFirst && held.has('up')
  let bits = isNeutralWanted ? NEUTRAL_FIRST_BIT : 0

  for (const button of held) {
    bits += BUTTON_BITS[button]
  }

  return bits
}

export function listenToButtons(settings: () => InputSettings) {
  // the button a key was pressed for, so changing the keys never leaves one held
  const heldKeys = new Map<string, Button>()
  const tapped = new Set<Button>()

  const buttonOf = (code: string) =>
    heldKeys.get(code) ?? BUTTONS.find((button) => settings().keys[button] === code) ?? spareKeys[code]

  const onKey = (event: KeyboardEvent) => {
    const button = buttonOf(event.code)

    if (!button || event.metaKey || event.ctrlKey || event.altKey) {
      return
    }

    event.preventDefault()

    if (event.type === 'keyup') {
      heldKeys.delete(event.code)
    } else if (!event.repeat) {
      heldKeys.set(event.code, button)
      tapped.add(button)
    }
  }

  const release = () => heldKeys.clear()

  window.addEventListener('keydown', onKey)
  window.addEventListener('keyup', onKey)
  window.addEventListener('blur', release)

  return {
    // called once a picture. a key pressed and let go since the last one counts too
    take: (): number => {
      const pad = navigator.getGamepads().find((one) => one?.connected)
      const held = new Set([...tapped, ...heldKeys.values(), ...(pad ? pressedOn(pad) : [])])

      tapped.clear()

      return bitsOf(held, settings().isNeutralFirst)
    },
    stop: () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('keyup', onKey)
      window.removeEventListener('blur', release)
    },
  }
}

export type HeldButtons = ReturnType<typeof listenToButtons>

// what the player holds on a keyboard or a controller
import type { Button } from '@brawltome/game-core'
import type { Held } from '../game/messages'
import type { Keys } from './buttons'
import { BUTTONS } from './buttons'
import { isTyped } from './text-fields'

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
  KeyV: 'throw',
  ShiftRight: 'dodge',
}

// the standard gamepad's numbers, with what each does in brawlhalla
const padButtons: Array<[number, Button]> = [
  [0, 'jump'],
  [1, 'heavy'],
  [2, 'light'],
  [3, 'heavy'],
  [4, 'throw'],
  [5, 'throw'],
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

// asking throws in an older browser without controllers, and in a frame that may not use them. that stays so while the
// page is open, and safari logs each time, so it is asked once
function askForPads(): () => Gamepad[] {
  let mayAsk = true

  return () => {
    if (!mayAsk) {
      return []
    }

    try {
      return navigator.getGamepads().filter((pad): pad is Gamepad => pad?.connected === true)
    } catch {
      mayAsk = false

      return []
    }
  }
}

// every controller plays, as a headset or an adapter can be listed as one too. a layout the browser doesn't know has its
// buttons in another order, so it only counts when there is nothing better
function pressedOnPads(pads: Gamepad[]): Button[] {
  const standardPads = pads.filter((pad) => pad.mapping === 'standard')
  const played = standardPads.length > 0 ? standardPads : pads

  return played.flatMap(pressedOn)
}

const metaKey = /^(Meta|OS)/

const modifiers = [
  { flag: 'ctrlKey', key: /^Control/ },
  { flag: 'altKey', key: /^Alt/ },
  { flag: 'metaKey', key: metaKey },
] as const

// the browser keeps its own shortcuts, but a modifier that is one of the player's keys doesn't make one
function isShortcut(event: KeyboardEvent, heldCodes: Iterable<string>): boolean {
  const own = [event.code, ...heldCodes]

  return modifiers.some(({ flag, key }) => event[flag] && !own.some((code) => key.test(code)))
}

export function listenToButtons(settings: () => InputSettings) {
  // the button a key was pressed for, so changing the keys never leaves one held
  const heldKeys = new Map<string, Button>()
  const tapped = new Set<Button>()
  const connectedPads = askForPads()

  const buttonOf = (code: string) =>
    heldKeys.get(code) ?? BUTTONS.find((button) => settings().keys[button] === code) ?? spareKeys[code]

  const release = () => heldKeys.clear()

  const onKeyDown = (event: KeyboardEvent) => {
    const button = buttonOf(event.code)

    if (!button || isTyped(event) || isShortcut(event, heldKeys.keys())) {
      return
    }

    event.preventDefault()

    if (!event.repeat) {
      heldKeys.set(event.code, button)
      tapped.add(button)
    }
  }

  const onKeyUp = (event: KeyboardEvent) => {
    if (heldKeys.delete(event.code)) {
      event.preventDefault()
    }

    // a mac tells nothing of the keys let go while command was down
    if (metaKey.test(event.code)) {
      release()
    }
  }

  window.addEventListener('keydown', onKeyDown)
  window.addEventListener('keyup', onKeyUp)
  window.addEventListener('blur', release)

  return {
    // called for each picture the game is asked for
    take: (): Held => {
      const buttons = new Set([...heldKeys.values(), ...pressedOnPads(connectedPads())])
      const held = { buttons: [...buttons], tapped: [...tapped], isNeutralFirst: settings().isNeutralFirst }

      tapped.clear()

      return held
    },
    stop: () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
      window.removeEventListener('blur', release)
    },
  }
}

export type HeldButtons = ReturnType<typeof listenToButtons>

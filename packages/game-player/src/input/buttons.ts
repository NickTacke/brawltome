import type { Button } from '@brawltome/game-core'

// in the order a page asks for them
export const BUTTONS = [
  'up',
  'left',
  'down',
  'right',
  'jump',
  'light',
  'heavy',
  'dodge',
  'throw',
] as const satisfies Button[]

// a key for each button, as KeyboardEvent.code names them
export type Keys = Record<Button, string>

export const DEFAULT_KEYS: Keys = {
  up: 'KeyW',
  left: 'KeyA',
  down: 'KeyS',
  right: 'KeyD',
  jump: 'Space',
  light: 'KeyJ',
  heavy: 'KeyK',
  dodge: 'ShiftLeft',
  throw: 'KeyL',
}

const arrows: Record<string, string> = { ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓' }

// what a key is called on a keyboard
export function keyLabel(code: string): string {
  const name = code
    .replace(/^(Key|Digit)/, '')
    .replace(/^Numpad/, 'Num ')
    .replace(/(Left|Right)$/, '')

  return arrows[code] ?? name
}

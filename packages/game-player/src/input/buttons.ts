export type Button = 'up' | 'down' | 'left' | 'right' | 'jump' | 'light' | 'heavy' | 'dodge'

export const BUTTONS: readonly Button[] = ['up', 'left', 'down', 'right', 'jump', 'light', 'heavy', 'dodge']

// the game's own bits for what is held
export const BUTTON_BITS: Record<Button, number> = {
  up: 1,
  down: 2,
  left: 4,
  right: 8,
  jump: 16,
  heavy: 64,
  light: 128,
  dodge: 256,
}

// the game's "Prioritize neutral over side": with it up, right and light is a neutral light, without it a side light
export const NEUTRAL_FIRST_BIT = 32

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

// how an input of a combo is pressed, toward an opponent on the right
const buttonsByInput: Record<string, Button[]> = {
  nlight: ['light'],
  slight: ['right', 'light'],
  dlight: ['down', 'light'],
  nair: ['light'],
  sair: ['right', 'light'],
  dair: ['down', 'light'],
  rec: ['heavy'],
  gp: ['down', 'heavy'],
  nsig: ['heavy'],
  ssig: ['right', 'heavy'],
  dsig: ['down', 'heavy'],
  jump: ['right', 'jump'],
  'chase dodge': ['right', 'dodge'],
}

export function buttonsOfInput(input: string): Button[] {
  return buttonsByInput[input] ?? []
}

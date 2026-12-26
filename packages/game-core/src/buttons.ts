export type Button = 'up' | 'down' | 'left' | 'right' | 'jump' | 'light' | 'heavy' | 'dodge' | 'throw'

// the game's own bits for what is held
const buttonBits: Record<Button, number> = {
  up: 1,
  down: 2,
  left: 4,
  right: 8,
  jump: 16,
  heavy: 64,
  light: 128,
  dodge: 256,
  throw: 512,
}

// the game's "Prioritize neutral over side": with it up, right and light is a neutral light, without it a side light
const neutralFirstBit = 32

export function bitsOf(buttons: Iterable<Button>, isNeutralFirst: boolean): number {
  const held = new Set(buttons)
  let bits = isNeutralFirst && held.has('up') ? neutralFirstBit : 0

  for (const button of held) {
    bits += buttonBits[button]
  }

  return bits
}

const directions = new Set<Button>(['up', 'down', 'left', 'right'])

// held to steer or to choose a move, where the others do something each time they are pressed
export const isDirection = (button: Button): boolean => directions.has(button)

// how an input is pressed, toward an opponent on the right
const buttonsByInput = {
  nlight: ['light'],
  slight: ['right', 'light'],
  dlight: ['down', 'light'],
  nair: ['light'],
  sair: ['right', 'light'],
  dair: ['down', 'light'],
  // in the air it is right that makes it go toward them
  rec: ['right', 'heavy'],
  gp: ['down', 'heavy'],
  nsig: ['heavy'],
  ssig: ['right', 'heavy'],
  dsig: ['down', 'heavy'],
  jump: ['right', 'jump'],
  'chase dodge': ['right', 'dodge'],
  'gravity cancel': ['dodge'],
} as const satisfies Record<string, readonly Button[]>

export type Input = keyof typeof buttonsByInput

export const isInput = (name: string): name is Input => Object.hasOwn(buttonsByInput, name)

export function buttonsOf(input: Input): readonly Button[] {
  return buttonsByInput[input]
}

// the one button of it that isn't a direction
export function mainButtonOf(input: Input): Button {
  const main = buttonsOf(input).find((button) => !isDirection(button))

  if (!main) {
    throw new Error(`${input} has no button of its own`)
  }

  return main
}

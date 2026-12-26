// what the other player can try from the moment they are hit. whoever dodges or jumps presses again and again from in
// the stun, so they are out on the first step they can be
import type { Button, Press } from '../../src'

export type Opponent = { name: string; way: Button[]; mashed?: 'dodge' | 'jump' }

// the one who does nothing
export const STANDING = 'stands'

const slot = 2
// longer than any combo takes
const mashedTimes = 100

const ways: Record<string, Button[]> = {
  left: ['left'],
  right: ['right'],
  up: ['up'],
  down: ['down'],
  'up-left': ['up', 'left'],
  'up-right': ['up', 'right'],
  'down-left': ['down', 'left'],
  'down-right': ['down', 'right'],
}

export const REACTING: Opponent[] = [
  ...['left', 'right', 'up', 'down'].map((name) => ({ name: `steers ${name}`, way: ways[name] })),
  { name: 'dodges on the spot', way: [], mashed: 'dodge' },
  ...Object.entries(ways).map(([name, way]): Opponent => ({ name: `dodges ${name}`, way, mashed: 'dodge' })),
  { name: 'jumps', way: [], mashed: 'jump' },
  { name: 'jumps left', way: ways.left, mashed: 'jump' },
  { name: 'jumps right', way: ways.right, mashed: 'jump' },
]

function mashedFrom(button: Button, step: number): Press[] {
  return Array.from({ length: mashedTimes }, (_, time) => {
    const at = step + time * 2

    return { buttons: [button], at, until: at + 1, slot }
  })
}

// every way of pressing it from this step on. a button goes down every other step, so there are two for one who mashes
export function reactionsOf({ way, mashed }: Opponent, step: number): Press[][] {
  const steered: Press = { buttons: way, at: step, until: Number.POSITIVE_INFINITY, slot }

  if (!mashed) {
    return [[steered]]
  }

  return [step, step + 1].map((first) => [steered, ...mashedFrom(mashed, first)])
}

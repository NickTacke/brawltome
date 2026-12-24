import type { Match } from '@brawltome/match-drawing'
import { moveNotation, playerStateAt } from '@brawltome/replay-core'

// the buttons in a fixed order, so held keys always read in the same order
const keys: Array<{ button: string; label: string }> = [
  { button: 'left', label: '←' },
  { button: 'up', label: '↑' },
  { button: 'down', label: '↓' },
  { button: 'right', label: '→' },
  { button: 'jump', label: 'Jump' },
  { button: 'lightAttack', label: 'Light' },
  { button: 'heavyAttack', label: 'Heavy' },
  { button: 'dodge', label: 'Dodge' },
  { button: 'throw', label: 'Throw' },
]

// heldButtonsAt is the move a player is in and the buttons they hold, as the inputs overlay writes them
export function heldButtonsAt(match: Match, slot: number, step: number): { move: string; labels: string[] } {
  const state = playerStateAt(match.timeline, slot, step)
  const held = new Set(state?.input)

  return {
    move: moveNotation(state?.move ?? ''),
    labels: keys.filter(({ button }) => held.has(button)).map(({ label }) => label),
  }
}

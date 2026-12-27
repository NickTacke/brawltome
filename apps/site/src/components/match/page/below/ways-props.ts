import { slotColour } from '../../match-styles'
import type { DodgeShared } from './DodgeScreen'
import type { DodgeGroup } from './dodge-parts'
import type { Dodge } from './dodges'
import type { PressProps } from './use-rested'

// what the drawing of where the chosen row's dodges went needs
export type WaysProps = Pick<DodgeShared, 'players' | 'slot' | 'slots' | 'replay'> & {
  // the chosen row's dodges
  dodges: Dodge[]
  // the enemies those dodges were about, the one most of them were about first
  enemies: number[]
  // the enemy in words: a name, or "the enemy" for several
  who: string
  // the way or the side that is looked at: pointed at, or kept by a press
  lit: DodgeGroup | null
  // the one a press kept
  kept: DodgeGroup | null
  partPropsOf: (group: DodgeGroup) => PressProps
}

// nothing punished is good news in the player's colour, as in the list, but quieter than a white figure so it is
// not taken for something to press
export function fineColour(slot: number): string {
  return `color-mix(in oklab, ${slotColour(slot)} 62%, var(--color-soft))`
}

type Counted = { dodges: Dodge[]; punished: number; lost: number }

// how many dodges and what they cost, as it is read out for one way
export function countSaid({ dodges, punished, lost }: Counted): string {
  const cost = punished + lost
  const count = dodges.length === 1 ? '1 dodge' : `${dodges.length} dodges`

  if (cost === 0) {
    return `${count}, none punished`
  }

  return cost === dodges.length && cost > 1 ? `${count}, all punished` : `${count}, ${cost} punished`
}

import type { CauseRecord, PunishCause } from '@brawltome/contracts'
import type { StoryOpening } from '../match-story'

// one way neutral was won, and what it did for the player and for the other side
export type NeutralCause = {
  cause: PunishCause
  label: string
  won: StoryOpening[]
  lost: StoryOpening[]
  damageWon: number
  damageLost: number
}

function damageOf(openings: StoryOpening[]): number {
  return openings.reduce((total, opening) => total + opening.damage, 0)
}

function causeOf({ cause, label }: CauseRecord, openings: StoryOpening[], slot: number): NeutralCause {
  const ofCause = openings.filter((opening) => opening.cause === cause)
  const won = ofCause.filter(({ attacker }) => attacker === slot)
  const lost = ofCause.filter(({ target }) => target === slot)

  return { cause, label, won, lost, damageWon: damageOf(won), damageLost: damageOf(lost) }
}

// the ways that happened, the one with the most damage on both sides first. the causes name every kind of opening and
// carry its label; the openings are the whole match's
export function readNeutralCauses(openings: StoryOpening[], causes: CauseRecord[], slot: number): NeutralCause[] {
  const totalOf = ({ damageWon, damageLost }: NeutralCause) => damageWon + damageLost

  return causes
    .map((record) => causeOf(record, openings, slot))
    .filter(({ won, lost }) => won.length + lost.length > 0)
    .toSorted((left, right) => totalOf(right) - totalOf(left))
}

// what one side of a cause did, by who did it
export function damageBySlot(openings: StoryOpening[]): Array<{ slot: number; damage: number }> {
  const slots = [...new Set(openings.map(({ attacker }) => attacker))].toSorted((left, right) => left - right)

  return slots.map((slot) => ({ slot, damage: damageOf(openings.filter(({ attacker }) => attacker === slot)) }))
}

import type { ComboSummary } from '@brawltome/game-player'

// what an address asks for: a combo by its id, or the training room of a weapon
export type LearnSearch = { combo?: string | undefined; room?: string | undefined }

// without a combo it is the training room
export type LearnChoice = { weapon: string; combo: ComboSummary | null }

// for game files that list no combos
const anyWeapon = 'Sword'

const roomOf = (weapon: string) => weapon.toLowerCase()

// in the order the combos come in
export function weaponsOf(combos: ComboSummary[]): string[] {
  return [...new Set(combos.map(({ weapon }) => weapon))]
}

export const combosOf = (combos: ComboSummary[], weapon: string) => combos.filter((combo) => combo.weapon === weapon)

export function firstOf(combos: ComboSummary[], weapon: string): LearnChoice {
  return { weapon, combo: combosOf(combos, weapon)[0] ?? null }
}

// an address that asks for nothing, or for what the game's files don't have, gets the first combo
export function choiceOf(combos: ComboSummary[], search: LearnSearch): LearnChoice {
  const combo = combos.find(({ id }) => id === search.combo)

  if (combo) {
    return { weapon: combo.weapon, combo }
  }

  const weapons = weaponsOf(combos)
  const room = weapons.find((weapon) => roomOf(weapon) === search.room?.toLowerCase())

  return room === undefined ? firstOf(combos, weapons[0] ?? anyWeapon) : { weapon: room, combo: null }
}

export function searchOf({ weapon, combo }: LearnChoice): LearnSearch {
  return combo ? { combo: combo.id } : { room: roomOf(weapon) }
}

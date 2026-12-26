import type { ComboSummary } from '@brawltome/game-player'

// in the order the combos come in
export function weaponsOf(combos: Array<Pick<ComboSummary, 'weapon'>>): string[] {
  return [...new Set(combos.map(({ weapon }) => weapon))]
}

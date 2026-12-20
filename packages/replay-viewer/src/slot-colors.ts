// a colour per slot, readable on a dark and a light background; the first two follow the game's red and blue teams
export const SLOT_COLORS = ['#e5484d', '#3e8ed0', '#30a46c', '#e2a336', '#8e4ec6', '#12a594', '#d6409f', '#978365']

export function slotColor(slot: number): string {
  const index = (((slot - 1) % SLOT_COLORS.length) + SLOT_COLORS.length) % SLOT_COLORS.length

  return SLOT_COLORS[index]
}

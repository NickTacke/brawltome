// a colour per slot, readable on a dark and a light background; the first two follow the game's red and blue teams
export const SLOT_COLORS = ['#e5484d', '#3e8ed0', '#30a46c', '#e2a336', '#8e4ec6', '#12a594', '#d6409f', '#978365']

// in a team match each side gets warm or cool colours, so who is with whom reads at a glance while every player keeps
// a colour of their own for the KO marks and hitboxes
const SIDE_COLORS = [
  ['#e5484d', '#e2a336'],
  ['#3e8ed0', '#30a46c'],
]

export function slotColor(slot: number): string {
  const index = (((slot - 1) % SLOT_COLORS.length) + SLOT_COLORS.length) % SLOT_COLORS.length

  return SLOT_COLORS[index]
}

type SidedPlayer = { slot: number; side: number }

// playerColors colours a team match by side, and anything else by slot
export function playerColors(players: SidedPlayer[], hasTeams: boolean): Map<number, string> {
  const sides = [...new Set(players.map((player) => player.side))].sort((left, right) => left - right)

  if (!hasTeams || sides.length !== SIDE_COLORS.length) {
    return new Map(players.map((player) => [player.slot, slotColor(player.slot)]))
  }

  const colors = new Map<number, string>()

  for (const [sideIndex, side] of sides.entries()) {
    const onSide = players.filter((player) => player.side === side).sort((left, right) => left.slot - right.slot)

    for (const [index, player] of onSide.entries()) {
      colors.set(player.slot, SIDE_COLORS[sideIndex]?.[index] ?? slotColor(player.slot))
    }
  }

  return colors
}

// a colour per slot a page gives, over the viewer's own
export type PageColors = Readonly<Record<number, string>>

// matchColors is the page's colour for each slot it names, and the viewer's for the rest
export function matchColors(players: SidedPlayer[], hasTeams: boolean, pageColors?: PageColors): Map<number, string> {
  const colors = playerColors(players, hasTeams)

  for (const player of players) {
    const pageColor = pageColors?.[player.slot]

    if (pageColor) {
      colors.set(player.slot, pageColor)
    }
  }

  return colors
}

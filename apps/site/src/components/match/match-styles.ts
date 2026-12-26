// one colour per slot, each dark enough for white to read on it, and checked for colour blindness against the page
// background and against each other
const slotColours = ['#3987e5', '#d95926', '#199e70', '#c98500', '#d94fc9', '#7f52c4', '#a169a7', '#37816d']

export function slotColour(slot: number): string {
  return slotColours[(slot - 1) % slotColours.length] ?? '#3987e5'
}

// the game tints a player from white through yellow and orange to dark red as their damage climbs
const damageStops: Array<[number, [number, number, number]]> = [
  [0, [226, 232, 240]],
  [45, [245, 208, 66]],
  [100, [240, 132, 44]],
  [150, [222, 56, 46]],
  [260, [112, 18, 34]],
]

export function damageColour(damage: number): string {
  const upperIndex = damageStops.findIndex(([at]) => at >= damage)

  if (upperIndex === 0) {
    return `rgb(${damageStops[0]?.[1].join(' ')})`
  }

  if (upperIndex < 0) {
    return `rgb(${damageStops.at(-1)?.[1].join(' ')})`
  }

  const [fromAt, from] = damageStops[upperIndex - 1]
  const [toAt, to] = damageStops[upperIndex]
  const progress = (damage - fromAt) / (toAt - fromAt)
  const mixed = from.map((channel, index) => Math.round(channel + ((to[index] ?? channel) - channel) * progress))

  return `rgb(${mixed.join(' ')})`
}

// the game's red goes too dark to read as text on the page
const mostTextDamage = 160

export function damageTextColour(damage: number): string {
  return damageColour(Math.min(damage, mostTextDamage))
}

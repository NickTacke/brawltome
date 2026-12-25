type Rgb = [number, number, number]

// the game's colour every 50 damage, from no damage to 300: `_-kS` in 11.00 keeps these at two thirds and multiplies
// them by 1.5. between two of them it is mixed
const every = 50

const stops: Rgb[] = [
  [255, 255, 255],
  [255, 255, 0],
  [255, 153, 0],
  [255, 0, 0],
  [191, 0, 0],
  [140, 0, 0],
  [74, 0, 0],
]

const lastStop: Rgb = [74, 0, 0]

export function damageColor(damage: number): string {
  const at = Math.max(0, damage / every)
  const index = Math.floor(at)
  const from = stops[index] ?? lastStop
  const to = stops[index + 1] ?? lastStop
  const mixed = from.map((channel, part) => Math.round(channel + ((to[part] ?? channel) - channel) * (at - index)))

  return `rgb(${mixed.join(', ')})`
}

// the game's reds go on getting darker, too dark to read as a number
const reddestNumber = 150

export function damageNumberColor(damage: number): string {
  return damageColor(Math.min(damage, reddestNumber))
}

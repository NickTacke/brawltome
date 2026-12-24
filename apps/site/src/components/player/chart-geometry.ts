export function smoothPath(coordinates: Array<{ x: number; y: number }>): string {
  const [first, ...rest] = coordinates

  if (!first) {
    return ''
  }

  let path = `M ${first.x} ${first.y}`
  let previous = first

  for (const point of rest) {
    const middleX = (previous.x + point.x) / 2

    path += ` C ${middleX} ${previous.y}, ${middleX} ${point.y}, ${point.x} ${point.y}`
    previous = point
  }

  return path
}

export function ratingAxisTicks(low: number, high: number): number[] {
  const span = high - low
  const step = span <= 300 ? 50 : span <= 800 ? 100 : 250
  const ticks: number[] = []

  for (let tick = Math.ceil(low / step) * step; tick < high; tick += step) {
    ticks.push(tick)
  }

  return ticks
}

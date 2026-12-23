import type { Knot } from './chart-shape'
import type { ChartPoint } from './rating-seasons'

const verticalPadding = 0.18
const minimumPaddingRating = 40

export function ratingRange(points: ChartPoint[]): { low: number; high: number } {
  const ratings = points.map((point) => point.rating)
  const low = Math.min(...ratings)
  const high = Math.max(...ratings)
  const padding = Math.max((high - low) * verticalPadding, minimumPaddingRating)

  return { low: low - padding, high: high + padding }
}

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

export type DayMark = { time: number; x: number }

// as wide as a label with some air, in a plot as narrow as a phone's
const closestDayMarks = 0.12

function dayOf(time: number): number {
  return Math.floor(time / 86_400_000)
}

// the line runs over the games played, so days without any take no room and a long evening gets its share. without
// games between its points it runs over time
export function placePoints(points: ChartPoint[]): number[] {
  const first = points[0]
  const last = points.at(-1)

  if (!first || !last) {
    return []
  }

  const games = last.games - first.games

  if (games > 0) {
    return points.map((point) => Math.min(Math.max((point.games - first.games) / games, 0), 1))
  }

  const duration = Math.max(last.time - first.time, 1)

  return points.map((point) => (point.time - first.time) / duration)
}

// two points at one place are a change without a game between them, and the later one counts
export function knotsOf(points: ChartPoint[], places: number[]): Knot[] {
  const byPlace = new Map(points.map((point, index) => [places[index], point.rating]))

  return [...byPlace].map(([x, rating]) => ({ x, rating })).sort((left, right) => left.x - right.x)
}

// where each day's games begin: at the point before its first one
function dayStarts(points: ChartPoint[], places: number[]): DayMark[] {
  return points.flatMap(({ time }, index) => {
    const previous = points[index - 1]

    if (!previous) {
      return { time, x: 0 }
    }

    return dayOf(previous.time) === dayOf(time) ? [] : { time, x: places[index - 1] }
  })
}

// of days too close together the one with the most games keeps its label
export function dayMarks(points: ChartPoint[], places: number[]): DayMark[] {
  const starts = dayStarts(points, places)
  const widths = new Map(starts.map((mark, index) => [mark, (starts[index + 1]?.x ?? 1) - mark.x]))
  const widestFirst = [...starts].sort((left, right) => (widths.get(right) ?? 0) - (widths.get(left) ?? 0))
  const kept: DayMark[] = []

  for (const mark of widestFirst) {
    if (kept.every(({ x }) => Math.abs(x - mark.x) >= closestDayMarks)) {
      kept.push(mark)
    }
  }

  return kept.sort((left, right) => left.x - right.x)
}

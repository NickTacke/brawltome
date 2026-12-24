import { bandAt, ratingBands } from '../player-format'
import type { ChartPoint } from '../rating-seasons'

export type RatingScale = { low: number; high: number }

const smallestSpan = 120
// shares of the span
const nearFloor = 0.5
const roomBelow = 0.25
const roomAbove = 0.08

const tickSteps = [20, 50, 100, 200, 250, 500, 1000]
const mostSteps = 4.5

function stepOf(span: number): number {
  return tickSteps.find((step) => span / step <= mostSteps) ?? 1000
}

// the bars stand on the floor of a rank when the ratings come near it, and on a round number otherwise, so what they
// are measured from is always written beside them
export function scaleOf(points: ChartPoint[]): RatingScale {
  const ratings = points.map(({ rating }) => rating)
  const lowest = Math.min(...ratings)
  const highest = Math.max(...ratings)
  const span = Math.max(highest - lowest, smallestSpan)
  const high = highest + span * roomAbove
  const floor = bandAt(lowest).rating

  if (lowest - floor < span * nearFloor) {
    return { low: floor, high }
  }

  const below = lowest - span * roomBelow
  const step = stepOf(high - below)

  return { low: Math.floor(below / step) * step, high }
}

// how far down the graph a rating stands, in percent
export function depthOf(rating: number, { low, high }: RatingScale): number {
  return 100 - ((rating - low) / (high - low)) * 100
}

export function ranksWithin({ low, high }: RatingScale) {
  return ratingBands.filter(({ rating }) => rating >= low && rating < high)
}

export function ticksOf({ low, high }: RatingScale): number[] {
  const step = stepOf(high - low)
  const first = Math.ceil(low / step)
  const count = Math.ceil(high / step) - first

  return Array.from({ length: count }, (_, index) => (first + index) * step)
}

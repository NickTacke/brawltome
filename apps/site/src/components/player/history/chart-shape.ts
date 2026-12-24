// what a rating line looks like, apart from where it is drawn: x runs from 0 to 1, y is a rating
export type Knot = { x: number; rating: number }

// enough that a glide between two lines looks the same as the lines themselves
const shapeSamples = 200

// a line at rest or halfway between two. its axis moves with it, so both are one shape
export type ChartShape = {
  ratings: number[]
  // where the rank they had starts, which a rating can be under
  rankFloors: number[]
  low: number
  high: number
}

type Slope = { knot: Knot; slope: number }

function secant(left: Knot, right: Knot): number {
  return (right.rating - left.rating) / (right.x - left.x)
}

function innerSlope(before: number, after: number): number {
  if (before * after <= 0) {
    return 0
  }

  const steepest = 3 * Math.min(Math.abs(before), Math.abs(after))

  return Math.sign(before) * Math.min(Math.abs(before + after) / 2, steepest)
}

// a curve that never rises above or falls below the points it joins, so it shows no rating the player didn't have
function slopesOf(knots: Knot[]): Slope[] {
  return knots.map((knot, index) => {
    const previous = knots[index - 1]
    const next = knots[index + 1]
    const before = previous ? secant(previous, knot) : null
    const after = next ? secant(knot, next) : null

    if (before === null || after === null) {
      return { knot, slope: before ?? after ?? 0 }
    }

    return { knot, slope: innerSlope(before, after) }
  })
}

function ratingBetween(left: Slope, right: Slope, x: number): number {
  const width = right.knot.x - left.knot.x
  const t = (x - left.knot.x) / width
  const s = 1 - t

  return (
    (1 + 2 * t) * s * s * left.knot.rating +
    t * s * s * width * left.slope +
    t * t * (3 - 2 * t) * right.knot.rating -
    t * t * s * width * right.slope
  )
}

// what `valueAt` is from the start of the line to its end
export function sampled(valueAt: (x: number) => number): number[] {
  return Array.from({ length: shapeSamples }, (_, index) => valueAt(index / (shapeSamples - 1)))
}

export function ratingsAlong(knots: Knot[]): number[] {
  const slopes = slopesOf(knots)
  let segment = 0

  return sampled((x) => {
    while (segment < slopes.length - 2 && slopes[segment + 1].knot.x < x) {
      segment += 1
    }

    const left = slopes[segment]
    const right = slopes[segment + 1]

    return right ? ratingBetween(left, right, x) : left.knot.rating
  })
}

export function sampledPath(ratings: number[], toY: (rating: number) => number): string {
  const last = Math.max(ratings.length - 1, 1)

  return ratings.map((rating, index) => `${index === 0 ? 'M' : 'L'} ${(index / last) * 100} ${toY(rating)}`).join(' ')
}

function between(from: number, to: number, progress: number): number {
  return from + (to - from) * progress
}

function eachBetween(from: number[], to: number[], progress: number): number[] {
  return to.map((value, index) => between(from[index] ?? value, value, progress))
}

export function shapeBetween(from: ChartShape, to: ChartShape, progress: number): ChartShape {
  return {
    ratings: eachBetween(from.ratings, to.ratings, progress),
    rankFloors: eachBetween(from.rankFloors, to.rankFloors, progress),
    low: between(from.low, to.low, progress),
    high: between(from.high, to.high, progress),
  }
}

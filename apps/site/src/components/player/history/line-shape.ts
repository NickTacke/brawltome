import { bandAt, tierFloor } from '../player-format'
import type { ChartPoint } from '../rating-seasons'
import type { RatingScale } from './chart-scale'
import type { ChartShape, Knot } from './chart-shape'
import { ratingsAlong, sampled } from './chart-shape'

// the line runs over the games played, so days without any take no room and a long evening gets its share. without
// games between its points it runs over time
function placePoints(points: ChartPoint[]): number[] {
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
function knotsOf(points: ChartPoint[], places: number[]): Knot[] {
  const byPlace = new Map(points.map((point, index) => [places[index], point.rating]))

  return [...byPlace].map(([x, rating]) => ({ x, rating })).sort((left, right) => left.x - right.x)
}

const fewReadings = 12

function straightAlong(knots: Knot[]): number[] {
  return sampled((x) => {
    const before = knots.findLast((knot) => knot.x <= x) ?? knots[0]
    const after = knots.find((knot) => knot.x >= x) ?? before
    const width = after.x - before.x

    return width > 0 ? before.rating + ((after.rating - before.rating) * (x - before.x)) / width : after.rating
  })
}

// a handful of readings weeks apart are joined by straight lines: a curve would draw games nobody saw
export function ratingsOf(points: ChartPoint[]): number[] {
  const knots = knotsOf(points, placePoints(points))

  return points.length > fewReadings ? ratingsAlong(knots) : straightAlong(knots)
}

function rankFloorsOf(points: ChartPoint[]): number[] {
  const places = placePoints(points)

  return sampled((x) => {
    const latest = points[places.findLastIndex((place) => place <= x)]

    return tierFloor(latest?.tier ?? null)
  })
}

export function shapeOf(points: ChartPoint[], scale: RatingScale): ChartShape {
  return { ratings: ratingsOf(points), rankFloors: rankFloorsOf(points), ...scale }
}

// between the samples the line is drawn through. x runs from 0 to 1
export function ratingAt(ratings: number[], x: number): number {
  const at = x * (ratings.length - 1)
  const before = ratings[Math.floor(at)] ?? 0
  const after = ratings[Math.ceil(at)] ?? before

  return before + (after - before) * (at - Math.floor(at))
}

export type Bar = { index: number; rating: number; colour: string }

export function barsOf({ ratings, rankFloors }: Pick<ChartShape, 'ratings' | 'rankFloors'>, count: number): Bar[] {
  return Array.from({ length: count }, (_, index) => {
    const x = index / (count - 1)
    const rating = ratingAt(ratings, x)

    return { index, rating, colour: bandAt(Math.max(rating, ratingAt(rankFloors, x))).colour }
  })
}

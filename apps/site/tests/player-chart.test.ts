import { describe, expect, test } from 'bun:test'
import { dayMarks, knotsOf, placePoints } from '../src/components/player/chart-geometry'
import { curvePath, ratingsAlong, shapeBetween } from '../src/components/player/chart-shape'
import type { ChartPoint } from '../src/components/player/rating-seasons'

function point(recordedAt: string, games: number, rating = 1500): ChartPoint {
  return {
    rating,
    peakRating: rating,
    tier: 'Gold 1',
    wins: 0,
    games,
    recordedAt,
    time: Date.parse(recordedAt),
  }
}

describe('where the points of a line stand', () => {
  test('an evening of games takes its share of the width, however short it was', () => {
    const points = [
      point('2026-12-01T18:00:00.000Z', 10),
      point('2026-12-20T18:00:00.000Z', 20),
      point('2026-12-20T21:00:00.000Z', 50),
    ]

    expect(placePoints(points)).toEqual([0, 0.25, 1])
  })

  test('points without games between them stand by their time', () => {
    const points = [
      point('2026-12-01T00:00:00.000Z', 10),
      point('2026-12-02T00:00:00.000Z', 10),
      point('2026-12-05T00:00:00.000Z', 10),
    ]

    expect(placePoints(points)).toEqual([0, 0.25, 1])
  })

  test('of two ratings after the same game the later one is drawn', () => {
    const points = [
      point('2026-12-01T00:00:00.000Z', 10, 1500),
      point('2026-12-02T00:00:00.000Z', 20, 1600),
      point('2026-12-03T00:00:00.000Z', 20, 1590),
    ]

    expect(knotsOf(points, placePoints(points))).toEqual([
      { x: 0, rating: 1500 },
      { x: 1, rating: 1590 },
    ])
  })
})

describe('the days under a line', () => {
  function labelsOf(points: ChartPoint[]) {
    return dayMarks(points, placePoints(points)).map(({ time, x }) => [new Date(time).getUTCDate(), x])
  }

  test('a day starts at the point its first games were counted from', () => {
    const points = [
      point('2026-12-20T18:00:00.000Z', 0),
      point('2026-12-20T20:00:00.000Z', 50),
      point('2026-12-22T20:00:00.000Z', 100),
    ]

    expect(labelsOf(points)).toEqual([
      [20, 0],
      [22, 0.5],
    ])
  })

  test('of days too close together the one with the most games keeps its label', () => {
    const points = [
      point('2026-12-19T18:00:00.000Z', 0),
      point('2026-12-19T20:00:00.000Z', 50),
      point('2026-12-20T20:00:00.000Z', 53),
      point('2026-12-21T20:00:00.000Z', 100),
    ]

    expect(labelsOf(points)).toEqual([
      [19, 0],
      [21, 0.53],
    ])
  })
})

describe('the curve of a line', () => {
  const knots = [
    { x: 0, rating: 1500 },
    { x: 0.1, rating: 1700 },
    { x: 0.2, rating: 1690 },
    { x: 1, rating: 1900 },
  ]

  test('shows no rating the player didn’t have', () => {
    const ratings = ratingsAlong(knots)

    expect(Math.min(...ratings)).toBe(1500)
    expect(Math.max(...ratings)).toBe(1900)
    expect(Math.max(...ratings.slice(0, 40))).toBeLessThanOrEqual(1700)
  })

  test('goes through every point', () => {
    const path = curvePath(knots, (rating) => rating)

    expect(path).toStartWith('M 0 1500')
    expect(path).toContain('10 1700')
    expect(path).toEndWith('100 1900')
  })

  test('halfway to another line, the line and its axis are halfway too', () => {
    const from = { ratings: [1000, 1200], low: 900, high: 1300 }
    const to = { ratings: [2000, 2000], low: 1900, high: 2100 }

    expect(shapeBetween(from, to, 0.5)).toEqual({ ratings: [1500, 1600], low: 1400, high: 1700 })
  })
})

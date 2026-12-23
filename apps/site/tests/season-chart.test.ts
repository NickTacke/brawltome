import { describe, expect, test } from 'bun:test'
import {
  axisCuts,
  chartDomain,
  dayTicks,
  ratingAt,
  ratingPercent,
  spreadEndMarks,
} from '../src/components/account/season-chart'

const ratings = [
  { time: 100, rating: 1800 },
  { time: 200, rating: 2000 },
]

const player = { brawlhallaId: 1, name: 'One', legendNameKey: null, seasonRatings: ratings }

describe('chartDomain', () => {
  test('is null when nobody has a line', () => {
    expect(chartDomain([{ ...player, seasonRatings: [] }])).toBeNull()
  })

  test('spans every player and leaves room above and below', () => {
    const later = { ...player, brawlhallaId: 2, seasonRatings: [{ time: 300, rating: 2150 }] }

    expect(chartDomain([player, later])).toEqual({
      start: 100,
      end: 300,
      low: 1758,
      high: 2192,
      bands: [{ low: 1758, high: 2192 }],
    })
  })
})

describe('a cut axis', () => {
  const low = {
    ...player,
    seasonRatings: [
      { time: 100, rating: 1250 },
      { time: 200, rating: 1350 },
    ],
  }

  const high = {
    ...player,
    seasonRatings: [
      { time: 100, rating: 2350 },
      { time: 200, rating: 2450 },
    ],
  }

  const domain = chartDomain([low, high])

  test('cuts the empty elo between players far apart', () => {
    expect(domain?.bands).toEqual([
      { low: 1210, high: 1390 },
      { low: 2310, high: 2490 },
    ])
  })

  test('gives both bands the same height and the cut the rest', () => {
    const bands = domain ?? { bands: [] }

    expect(ratingPercent(bands, 2490)).toBe(0)
    expect(ratingPercent(bands, 2310)).toBeCloseTo(47)
    expect(ratingPercent(bands, 1390)).toBeCloseTo(53)
    expect(ratingPercent(bands, 1210)).toBeCloseTo(100)
    expect(axisCuts(bands)).toHaveLength(1)
    expect(axisCuts(bands)[0]).toBeCloseTo(47)
  })

  test('keeps an elo inside the cut between the two bands', () => {
    const inCut = ratingPercent(domain ?? { bands: [] }, 1800)

    expect(inCut).toBeGreaterThanOrEqual(47)
    expect(inCut).toBeLessThanOrEqual(53)
  })

  test('leaves the axis whole when a climbing player fills the gap', () => {
    const climber = {
      ...player,
      seasonRatings: [
        { time: 100, rating: 1500 },
        { time: 200, rating: 2300 },
      ],
    }

    expect(chartDomain([low, climber, high])?.bands).toHaveLength(1)
  })
})

describe('ratingAt', () => {
  test('has no elo before the first game of the season', () => {
    expect(ratingAt(ratings, 50)).toBeNull()
  })

  test('reads between two points', () => {
    expect(ratingAt(ratings, 150)).toBe(1900)
  })

  test('holds the last elo', () => {
    expect(ratingAt(ratings, 900)).toBe(2000)
  })
})

describe('spreadEndMarks', () => {
  test('leaves marks with room where they are', () => {
    const marks = [
      { brawlhallaId: 1, y: 20 },
      { brawlhallaId: 2, y: 60 },
    ]

    expect(spreadEndMarks(marks, 10)).toEqual(marks)
  })

  test('pushes close marks apart and keeps them inside the plot', () => {
    const spread = spreadEndMarks(
      [
        { brawlhallaId: 1, y: 97 },
        { brawlhallaId: 2, y: 98 },
        { brawlhallaId: 3, y: 99 },
      ],
      10,
    )

    expect(spread.map(({ y }) => y)).toEqual([75, 85, 95])
  })

  test('moves a close pair to both sides of where it was', () => {
    const spread = spreadEndMarks(
      [
        { brawlhallaId: 1, y: 50 },
        { brawlhallaId: 2, y: 50 },
      ],
      10,
    )

    expect(spread.map(({ y }) => y)).toEqual([45, 55])
  })

  test('keeps more marks than fit inside the plot', () => {
    const marks = Array.from({ length: 20 }, (_, index) => ({ brawlhallaId: index, y: 50 }))
    const heights = spreadEndMarks(marks, 10).map(({ y }) => y)

    expect(Math.min(...heights)).toBeGreaterThanOrEqual(0)
    expect(Math.max(...heights)).toBeLessThanOrEqual(100)
  })
})

describe('dayTicks', () => {
  const dayMs = 24 * 60 * 60 * 1000

  test('marks every midnight of a short season', () => {
    expect(dayTicks(0.5 * dayMs, 3.2 * dayMs, 7)).toEqual([dayMs, 2 * dayMs, 3 * dayMs])
  })

  test('keeps even steps, counted back from the last day, when there are more days than labels', () => {
    expect(dayTicks(0, 10.5 * dayMs, 4)).toEqual([dayMs, 4 * dayMs, 7 * dayMs, 10 * dayMs])
  })
})

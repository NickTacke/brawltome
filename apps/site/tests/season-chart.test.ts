import { describe, expect, test } from 'bun:test'
import { chartDomain, ratingAt, spreadEndMarks } from '../src/components/account/season-chart'

const ratings = [
  { time: 100, rating: 1800 },
  { time: 200, rating: 2000 },
]

const player = { brawlhallaId: 1, name: 'One', legendNameKey: null, tier: 'Diamond', seasonRatings: ratings }

describe('chartDomain', () => {
  test('is null when nobody has a line', () => {
    expect(chartDomain([{ ...player, seasonRatings: [] }])).toBeNull()
  })

  test('spans every player and leaves room above and below', () => {
    const later = { ...player, brawlhallaId: 2, seasonRatings: [{ time: 300, rating: 2400 }] }

    expect(chartDomain([player, later])).toEqual({ start: 100, end: 300, low: 1728, high: 2472 })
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

  test('keeps more marks than fit inside the plot', () => {
    const marks = Array.from({ length: 20 }, (_, index) => ({ brawlhallaId: index, y: 50 }))
    const heights = spreadEndMarks(marks, 10).map(({ y }) => y)

    expect(Math.min(...heights)).toBeGreaterThanOrEqual(0)
    expect(Math.max(...heights)).toBeLessThanOrEqual(100)
  })
})

import { describe, expect, test } from 'bun:test'
import type { Season } from '../src/components/player/rating-seasons'
import { seasonsWithPoints, seasonTotals } from '../src/components/player/rating-seasons'

function point(recordedAt: string, rating = 1500, games = 2) {
  return {
    rating,
    peakRating: rating,
    tier: 'Gold 1',
    wins: 1,
    games,
    recordedAt,
  }
}

const seasonStarts = [
  { season: 39, startsAt: '1970-01-01T00:00:00.000Z' },
  { season: 40, startsAt: '2026-03-25T14:00:00.000Z' },
]

function ids(seasons: Season[]): number[] {
  return seasons.map((season) => season.id)
}

describe('seasonsWithPoints', () => {
  test('a point exactly at a start belongs to the new season', () => {
    const history = [
      point('2026-03-01T00:00:00.000Z'),
      point('2026-03-25T13:59:59.000Z'),
      point('2026-03-25T14:00:00.000Z', 1500, 1),
      point('2026-03-26T00:00:00.000Z'),
    ]

    const seasons = seasonsWithPoints(history, seasonStarts)

    expect(ids(seasons)).toEqual([40, 39])
    expect(seasons[0]?.points).toHaveLength(2)
    expect(seasons[0]?.points[0]?.recordedAt).toBe('2026-03-25T14:00:00.000Z')
  })

  test('games played before the ladder resets still belong to the season that ended', () => {
    const history = [
      point('2026-03-24T00:00:00.000Z', 2000, 100),
      point('2026-03-25T14:20:00.000Z', 2010, 101),
      point('2026-03-25T14:50:00.000Z', 2020, 102),
      point('2026-03-25T15:30:00.000Z', 1500, 3),
      point('2026-03-25T18:00:00.000Z', 1510, 12),
    ]

    const seasons = seasonsWithPoints(history, seasonStarts)

    expect(seasons.map(({ points }) => points.map(({ games }) => games))).toEqual([
      [3, 12],
      [100, 101, 102],
    ])
  })

  test('first points from before the ladder reset belong to the season that ended', () => {
    const history = [
      point('2026-03-25T14:20:00.000Z', 2090, 299),
      point('2026-03-25T14:30:00.000Z', 2100, 300),
      point('2026-04-01T00:00:00.000Z', 1500, 3),
      point('2026-04-02T00:00:00.000Z', 1510, 12),
    ]

    const seasons = seasonsWithPoints(history, seasonStarts)

    expect(seasons.map(({ id, points }) => [id, points.map(({ games }) => games)])).toEqual([
      [40, [3, 12]],
      [39, [299, 300]],
    ])
  })

  test('first points right after the ladder reset belong to the new season', () => {
    const history = [
      point('2026-03-25T15:20:00.000Z', 1500, 3),
      point('2026-03-25T15:40:00.000Z', 1510, 5),
      point('2026-03-26T00:00:00.000Z', 1520, 12),
    ]

    const seasons = seasonsWithPoints(history, seasonStarts)

    expect(seasons.map(({ id, points }) => [id, points.map(({ games }) => games)])).toEqual([[40, [3, 5, 12]]])
  })

  test('sorts the points of a season by time', () => {
    const history = [point('2026-03-27T00:00:00.000Z', 1600), point('2026-03-26T00:00:00.000Z', 1500)]

    expect(seasonsWithPoints(history, seasonStarts)[0]?.points.map(({ rating }) => rating)).toEqual([1500, 1600])
  })

  test('a rating saved without its tier gets the one it falls in', () => {
    const history = [
      { ...point('2026-03-26T00:00:00.000Z', 2100), tier: null },
      point('2026-03-27T00:00:00.000Z', 1500),
    ]

    expect(seasonsWithPoints(history, seasonStarts)[0]?.points.map(({ tier }) => tier)).toEqual(['Diamond', 'Gold 1'])
  })

  test('has a season that was seen once', () => {
    const history = [
      point('2026-03-01T00:00:00.000Z'),
      point('2026-03-26T00:00:00.000Z'),
      point('2026-03-27T00:00:00.000Z'),
    ]

    expect(ids(seasonsWithPoints(history, seasonStarts))).toEqual([40, 39])
  })

  test('leaves out a season without points', () => {
    expect(ids(seasonsWithPoints([point('2026-03-26T00:00:00.000Z')], seasonStarts))).toEqual([40])
  })

  test('a player last seen before the ladder resets has no new season yet', () => {
    const history = [point('2026-03-25T14:30:00.000Z', 2100, 300)]

    expect(ids(seasonsWithPoints(history, seasonStarts))).toEqual([39])
  })

  test('a first point from before the ladder resets is last season also when more games follow it', () => {
    const history = [point('2026-03-25T14:30:00.000Z', 2100, 300), point('2026-05-01T00:00:00.000Z', 2150, 400)]

    const seasons = seasonsWithPoints(history, seasonStarts)

    expect(seasons.map(({ id, points }) => [id, points.map(({ games }) => games)])).toEqual([
      [40, [400]],
      [39, [300]],
    ])
  })

  test('no season starts gives no seasons', () => {
    expect(seasonsWithPoints([point('2026-03-26T00:00:00.000Z')], [])).toEqual([])
  })

  test('no history gives no seasons', () => {
    expect(seasonsWithPoints([], seasonStarts)).toEqual([])
  })
})

describe('seasonTotals', () => {
  const [season] = seasonsWithPoints([point('2026-03-26T00:00:00.000Z', 1980)], seasonStarts)

  test('has the rank of a peak that no reading was at', () => {
    const points = season.points.map((each) => ({ ...each, tier: 'Platinum 5', peakRating: 2010 }))

    expect(seasonTotals({ points })).toMatchObject({ peak: 2010, tier: 'Diamond' })
  })

  test('keeps the division of a peak within the same rank', () => {
    const points = season.points.map((each) => ({ ...each, tier: 'Platinum 5', peakRating: 1990 }))

    expect(seasonTotals({ points })).toMatchObject({ peak: 1990, tier: 'Platinum 5' })
  })

  test('is Valhallan once any reading was, also below the peak', () => {
    const [peak] = season.points

    const points = [
      { ...peak, tier: 'Diamond', rating: 2853, peakRating: 2853 },
      { ...peak, tier: 'Valhallan', rating: 2829, peakRating: 2853 },
    ]

    expect(seasonTotals({ points })).toMatchObject({ peak: 2853, tier: 'Valhallan' })
  })
})

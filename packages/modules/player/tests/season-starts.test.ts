import { describe, expect, test } from 'bun:test'
import { detectSeasonStarts, seasonAt, seasonSpan } from '../domain/season-starts'

const seasonThirtyNine = { season: 39, startsAt: '1970-01-01T00:00:00.000Z' }

const days = [
  { day: '2026-03-25', drops: 62, points: 23579 },
  { day: '2026-03-26', drops: 94, points: 575 },
  { day: '2026-03-29', drops: 54, points: 178 },
  { day: '2026-04-06', drops: 95, points: 260 },
  { day: '2026-05-31', drops: 34, points: 270 },
  { day: '2026-06-23', drops: 31, points: 226 },
  { day: '2026-06-24', drops: 95, points: 266 },
  { day: '2026-07-28', drops: 33, points: 108 },
  { day: '2026-09-22', drops: 9, points: 156 },
  { day: '2026-09-23', drops: 36, points: 133 },
  { day: '2026-10-05', drops: 294, points: 482 },
]

describe('detectSeasonStarts', () => {
  test('finds each reset and rounds it to its wednesday', () => {
    expect(detectSeasonStarts(days)).toEqual([
      seasonThirtyNine,
      { season: 40, startsAt: '2026-03-25T14:00:00.000Z' },
      { season: 41, startsAt: '2026-06-24T14:00:00.000Z' },
      { season: 42, startsAt: '2026-09-23T14:00:00.000Z' },
    ])
  })

  test('returns only the first season with no history', () => {
    expect(detectSeasonStarts([])).toEqual([seasonThirtyNine])
  })

  test('ignores a day with too few falling game counts', () => {
    expect(detectSeasonStarts([{ day: '2026-03-25', drops: 29, points: 50 }])).toEqual([seasonThirtyNine])
  })

  test('ignores a day just under the share', () => {
    expect(detectSeasonStarts([{ day: '2026-03-25', drops: 30, points: 121 }])).toEqual([seasonThirtyNine])
  })

  test('counts a day exactly at the share', () => {
    expect(detectSeasonStarts([{ day: '2026-03-25', drops: 30, points: 120 }])).toEqual([
      seasonThirtyNine,
      { season: 40, startsAt: '2026-03-25T14:00:00.000Z' },
    ])
  })
})

const seasons = [
  seasonThirtyNine,
  { season: 40, startsAt: '2026-03-25T14:00:00.000Z' },
  { season: 41, startsAt: '2026-06-24T14:00:00.000Z' },
]

describe('seasonAt', () => {
  test.each([
    ['2024-01-01T00:00:00.000Z', 39],
    ['1970-01-01T00:00:00.000Z', 39],
    ['2026-06-24T13:00:00.000Z', 40],
    // the ladder still serves the old standings for a while after the start
    ['2026-06-24T15:59:59.999Z', 40],
    ['2026-06-24T16:00:00.000Z', 41],
    ['2026-12-01T00:00:00.000Z', 41],
  ])('a standing seen at %s is from season %p', (seenAt, season) => {
    expect(seasonAt(seasons, new Date(seenAt))).toBe(season)
  })
})

describe('seasonSpan', () => {
  test('runs from one reset of the ladder to the next', () => {
    expect(seasonSpan(seasons, 40)).toEqual({
      startsAt: '2026-03-25T16:00:00.000Z',
      endsAt: '2026-06-24T16:00:00.000Z',
    })
  })

  test('has no end for the running season, and no span for one we do not know', () => {
    expect(seasonSpan(seasons, 41)).toEqual({ startsAt: '2026-06-24T16:00:00.000Z', endsAt: null })
    expect(seasonSpan(seasons, 42)).toBeNull()
  })
})

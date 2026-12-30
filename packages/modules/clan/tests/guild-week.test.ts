import { describe, expect, test } from 'bun:test'
import { guildWeekStarting, rankedWeekEnding } from '../domain/guild-week'

describe('guildWeekStarting', () => {
  test.each([
    ['2026-12-30T10:30:00.000Z', '2026-12-31'],
    ['2026-12-31T10:30:00.000Z', '2026-12-31'],
    ['2027-01-01T00:00:00.000Z', '2027-01-07'],
  ])('a count at %s opens the week of %s', (countedAt, weekStarting) => {
    expect(guildWeekStarting(new Date(countedAt))).toBe(weekStarting)
  })
})

describe('rankedWeekEnding', () => {
  test.each([
    ['2026-12-29T12:00:00.000Z', false, '2026-12-24'],
    ['2026-12-30T09:00:00.000Z', false, '2026-12-24'],
    ['2026-12-30T12:00:00.000Z', true, '2026-12-31'],
    ['2026-12-31T00:00:00.000Z', false, '2026-12-31'],
    ['2027-01-05T21:00:00.000Z', false, '2026-12-31'],
  ])(
    'a board read at %s, with new ranks: %p, ranks the week that ends on %s',
    (collectedAt, isNewRanking, weekEnding) => {
      expect(rankedWeekEnding(new Date(collectedAt), isNewRanking)).toBe(weekEnding)
    },
  )
})

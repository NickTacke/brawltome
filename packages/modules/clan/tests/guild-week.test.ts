import { describe, expect, test } from 'bun:test'
import { guildWeekStarting } from '../domain/guild-week'

describe('guildWeekStarting', () => {
  test.each([
    ['2026-12-30T10:30:00.000Z', '2026-12-31'],
    ['2026-12-31T10:30:00.000Z', '2026-12-31'],
    ['2027-01-01T00:00:00.000Z', '2027-01-07'],
  ])('a count at %s opens the week of %s', (countedAt, weekStarting) => {
    expect(guildWeekStarting(new Date(countedAt))).toBe(weekStarting)
  })
})

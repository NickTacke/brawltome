import { describe, expect, test } from 'bun:test'
import { fixEncoding, formatDay, formatDayAndMonth, formatWhole, ordinalSuffix, timeAgo } from '../src/lib'

describe('formatWhole', () => {
  test('groups a numeric string by thousands', () => {
    expect(formatWhole('12750731')).toBe('12,750,731')
  })

  test('keeps precision above the safe integer range', () => {
    expect(formatWhole(9007199254740993n)).toBe('9,007,199,254,740,993')
  })
})

describe('formatDay', () => {
  test('says unknown when there is no date', () => {
    expect(formatDay(null)).toBe('Unknown')
  })

  test('formats the day in utc', () => {
    expect(formatDay('2024-03-01T23:30:00Z')).toBe('1 Mar 2024')
  })

  test('abbreviates september the same way everywhere', () => {
    expect(formatDay('2020-09-09T00:00:00Z')).toBe('9 Sep 2020')
  })
})

describe('timeAgo', () => {
  const now = new Date('2026-11-09T12:00:00Z')

  function secondsBeforeNow(seconds: number): string {
    return new Date(now.getTime() - seconds * 1000).toISOString()
  }

  test('says just now under a minute', () => {
    expect(timeAgo(secondsBeforeNow(59), now)).toBe('just now')
  })

  test('counts whole minutes', () => {
    expect(timeAgo(secondsBeforeNow(90), now)).toBe('1 min ago')
  })

  test('counts whole hours', () => {
    expect(timeAgo(secondsBeforeNow(2 * 60 * 60), now)).toBe('2 h ago')
  })

  test('counts whole days', () => {
    expect(timeAgo(secondsBeforeNow(3 * 24 * 60 * 60), now)).toBe('3 d ago')
  })
})

describe('fixEncoding', () => {
  test('repairs a name stored as utf-8 read as latin-1', () => {
    expect(fixEncoding('MÃ¼ller')).toBe('Müller')
  })

  test('leaves a correctly encoded name alone', () => {
    expect(fixEncoding('Müller')).toBe('Müller')
  })

  test('turns a missing name into an empty string', () => {
    expect(fixEncoding(null)).toBe('')
  })
})

describe('formatters on bad input', () => {
  test('formatWhole drops a fraction instead of throwing', () => {
    expect(formatWhole(12.5)).toBe('12')
  })

  test('formatWhole shows a dash for anything that is not a whole number', () => {
    expect(formatWhole('12.5')).toBe('—')
    expect(formatWhole('abc')).toBe('—')
    expect(formatWhole('')).toBe('—')
    expect(formatWhole(Number.NaN)).toBe('—')
  })

  test('formatDay and timeAgo say unknown for a bad date', () => {
    expect(formatDay('garbage')).toBe('Unknown')
    expect(timeAgo('garbage')).toBe('Unknown')
  })
})

describe('formatDayAndMonth', () => {
  // chrome's Intl says Sept, which breaks hydration against the server's Sep
  test('spells september the same everywhere', () => {
    expect(formatDayAndMonth(Date.parse('2026-09-25T12:00:00.000Z'))).toBe('25 Sep')
  })

  test('reads the day in utc', () => {
    expect(formatDayAndMonth(Date.parse('2026-10-01T23:30:00.000Z'))).toBe('1 Oct')
  })
})

test('a place is said as in english, also past twenty', () => {
  const said = [1, 2, 3, 4, 11, 12, 13, 21, 22, 23, 101, 111].map((place) => `${place}${ordinalSuffix(place)}`)

  expect(said.join(' ')).toBe('1st 2nd 3rd 4th 11th 12th 13th 21st 22nd 23rd 101st 111th')
})

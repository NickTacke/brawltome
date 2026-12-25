import { describe, expect, test } from 'bun:test'
import { believedPlayedAt } from '../domain/played-time'

const now = new Date('2026-12-22T12:00:00.000Z')
const minuteMs = 60 * 1000

describe('when a file says its match was played', () => {
  test('a time in the past is believed as it is', () => {
    const played = new Date('2026-12-20T18:30:00.000Z')

    expect(believedPlayedAt(played.getTime(), now)).toEqual(played)
  })

  test('a time a few minutes ahead of ours is a clock that runs fast, so the match was played now', () => {
    expect(believedPlayedAt(now.getTime() + 4 * minuteMs, now)).toEqual(now)
  })

  test('a time further ahead is not believed', () => {
    expect(believedPlayedAt(now.getTime() + 6 * minuteMs, now)).toBeNull()
  })

  test('a time from before 2014 is not believed', () => {
    expect(believedPlayedAt(Date.UTC(2013, 11, 31, 23, 59), now)).toBeNull()
    expect(believedPlayedAt(0, now)).toBeNull()
    expect(believedPlayedAt(Date.UTC(2014, 0, 1), now)).toEqual(new Date('2014-01-01T00:00:00.000Z'))
  })

  test('no time, or one that is no number, is not believed', () => {
    expect(believedPlayedAt(undefined, now)).toBeNull()
    expect(believedPlayedAt(Number.NaN, now)).toBeNull()
  })
})

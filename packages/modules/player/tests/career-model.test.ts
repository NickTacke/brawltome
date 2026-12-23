import { describe, expect, test } from 'bun:test'
import { careerFreshness } from '../domain/career-profile'

describe('career freshness', () => {
  test('uses last success with an inclusive twelve-hour freshness boundary', () => {
    const lastSuccess = new Date('2026-08-09T10:00:00Z')

    expect(careerFreshness(null, null, new Date('2026-08-09T11:00:00Z'))).toBe('unavailable')
    expect(careerFreshness(lastSuccess, 'v0-player-snapshot', new Date('2026-08-09T22:00:00Z'))).toBe('fresh')
    expect(careerFreshness(lastSuccess, 'v0-player-snapshot', new Date('2026-08-09T22:00:00.001Z'))).toBe('stale')
    expect(careerFreshness(lastSuccess, 'legacy-v2', lastSuccess)).toBe('stale')
  })
})

import { describe, expect, test } from 'bun:test'
import { secondsUntilUtcMidnight } from '../../domain/client-limits'

describe('replay-api daily limit', () => {
  test('starts over at midnight UTC', () => {
    expect(secondsUntilUtcMidnight(new Date('2026-12-20T23:59:30Z'))).toBe(30)
    expect(secondsUntilUtcMidnight(new Date('2026-12-31T00:00:00Z'))).toBe(24 * 60 * 60)
  })
})

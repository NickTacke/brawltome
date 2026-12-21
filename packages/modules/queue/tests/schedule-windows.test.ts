import { describe, expect, test } from 'bun:test'
import { scheduledDedupeKey } from '../domain/schedule-windows'

describe('scheduledDedupeKey', () => {
  test('keys each window of a schedule apart', () => {
    expect(scheduledDedupeKey('schedule-1', 7, undefined)).toBe('schedule:schedule-1:7')
    expect(scheduledDedupeKey('schedule-1', 8, undefined)).toBe('schedule:schedule-1:8')
  })

  test('gives every window one key when the kind keeps one active run', () => {
    expect(scheduledDedupeKey('schedule-1', 7, 'deep-crawl')).toBe('schedule:schedule-1:deep-crawl')
    expect(scheduledDedupeKey('schedule-1', 8, 'deep-crawl')).toBe('schedule:schedule-1:deep-crawl')
  })
})

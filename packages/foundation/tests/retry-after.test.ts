import { describe, expect, test } from 'bun:test'
import { readRetryAfterSeconds } from '../index'

function readHeader(value: string): number {
  return readRetryAfterSeconds(new Headers({ 'retry-after': value }), 5)
}

describe('readRetryAfterSeconds', () => {
  test('reads seconds', () => {
    expect(readHeader('30')).toBe(30)
  })

  test('counts the seconds until a date', () => {
    const inOneMinute = new Date(Date.now() + 60_000).toUTCString()

    // the header has whole seconds, and the clock moves between writing and reading it
    expect(readHeader(inOneMinute)).toBeWithin(55, 61)
  })

  test('gives the fallback for a missing, unreadable, zero or past value', () => {
    expect(readRetryAfterSeconds(new Headers(), 5)).toBe(5)
    expect(readHeader('soon')).toBe(5)
    expect(readHeader('0')).toBe(5)
    expect(readHeader('Wed, 21 Oct 2020 07:28:00 GMT')).toBe(5)
  })
})

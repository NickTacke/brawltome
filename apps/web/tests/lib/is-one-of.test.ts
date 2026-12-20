import { describe, expect, it } from 'bun:test'
import { isOneOf } from '../../src/lib/is-one-of'

describe('isOneOf', () => {
  const allowed = ['xp', 'default'] as const

  it('accepts a listed value', () => {
    expect(isOneOf(allowed, 'xp')).toBe(true)
  })

  it('rejects an unlisted value, an empty string and null', () => {
    expect(isOneOf(allowed, 'level')).toBe(false)
    expect(isOneOf(allowed, '')).toBe(false)
    expect(isOneOf(allowed, null)).toBe(false)
  })
})

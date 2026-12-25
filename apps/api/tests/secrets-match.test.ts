import { describe, expect, it } from 'bun:test'
import { secretsMatch } from '../src/auth/secrets-match'

describe('secretsMatch', () => {
  it('returns true for matching secrets', () => {
    expect(secretsMatch('my-secret-value', 'my-secret-value')).toBe(true)
  })

  it('returns false for same-length wrong secret', () => {
    expect(secretsMatch('wrong-secret-val', 'my-secret-value!')).toBe(false)
  })

  it('returns false when provided is undefined', () => {
    expect(secretsMatch(undefined, 'my-secret-value')).toBe(false)
  })

  it('returns false when expected is undefined', () => {
    expect(secretsMatch('my-secret-value', undefined)).toBe(false)
  })

  it('returns false for an empty secret, even when the caller sends one too', () => {
    expect(secretsMatch('', '')).toBe(false)
  })

  it('returns false for different lengths without throwing', () => {
    expect(() => secretsMatch('short', 'a-much-longer-secret')).not.toThrow()
    expect(secretsMatch('short', 'a-much-longer-secret')).toBe(false)
  })

  it('returns false for as many characters but more bytes', () => {
    expect(secretsMatch('abcé', 'abcd')).toBe(false)
  })
})

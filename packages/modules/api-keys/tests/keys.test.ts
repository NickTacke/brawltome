import { describe, expect, test } from 'bun:test'
import { generateApiKey, hashApiKey, keyPrefixOf, parseApiKey } from '../domain/keys'

describe('api keys', () => {
  test('are bt_ and 32 base62 characters, different every time', () => {
    const keys = Array.from({ length: 100 }, generateApiKey)

    for (const key of keys) {
      expect(key).toMatch(/^bt_[0-9A-Za-z]{32}$/)
    }

    expect(new Set(keys).size).toBe(100)
  })

  test('are stored as their sha256 and told apart by their first 8 characters', () => {
    const key = parseApiKey('bt_0123456789abcdefghijABCDEFGHIJxy')

    expect(key).not.toBeNull()

    expect(hashApiKey(key as NonNullable<typeof key>)).toBe(
      new Bun.CryptoHasher('sha256').update('bt_0123456789abcdefghijABCDEFGHIJxy').digest('hex'),
    )

    expect(keyPrefixOf(key as NonNullable<typeof key>)).toBe('bt_01234')
  })

  test('anything without a key’s shape is no key', () => {
    for (const value of [
      undefined,
      '',
      'bt_short',
      'xx_0123456789abcdefghijABCDEFGHIJxy',
      'bt_0123456789abcdefghijABCDEFGHIJx!',
    ]) {
      expect(parseApiKey(value)).toBeNull()
    }
  })
})

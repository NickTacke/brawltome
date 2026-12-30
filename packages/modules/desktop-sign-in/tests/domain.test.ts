import { describe, expect, test } from 'bun:test'
import { cleanDeviceName } from '../domain/device-names'
import { generateSecret, hashSecret, parseSecret } from '../domain/secrets'
import { formatUserCode, generateUserCode, parseUserCode } from '../domain/user-codes'

describe('a user code', () => {
  test('is eight characters nobody mixes up', () => {
    for (let count = 0; count < 200; count++) {
      expect(generateUserCode()).toMatch(/^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{8}$/)
    }
  })

  test('is read with or without its dash, in either case', () => {
    for (const typed of ['ABCD-2345', 'abcd-2345', 'ABCD2345', ' abcd 2345 ']) {
      const code = parseUserCode(typed)

      expect(code && formatUserCode(code)).toBe('ABCD-2345')
    }
  })

  test('is nothing else: no address, no other length and no character it never has', () => {
    const others = [
      undefined,
      '',
      'ABCD-234',
      'ABCD-23456',
      'ABCD-1234',
      'ABCD-O234',
      '//evil.test',
      'ABCD234/',
      'ＡBCD2345',
    ]

    for (const other of others) {
      expect(parseUserCode(other)).toBeNull()
    }
  })
})

describe('a secret', () => {
  test('is 32 random bytes that are safe in a header', () => {
    const secrets = new Set(Array.from({ length: 100 }, generateSecret))

    expect(secrets.size).toBe(100)

    for (const secret of secrets) {
      expect(Buffer.from(secret, 'base64url')).toHaveLength(32)
      expect(parseSecret(secret)).toBe(secret)
      expect(hashSecret(secret)).toMatch(/^[0-9a-f]{64}$/)
    }
  })

  test('of another shape is refused before anything looks for it', () => {
    for (const other of [null, '', 'short', 'a'.repeat(44), `${'a'.repeat(42)} `, `bt_${'a'.repeat(32)}`]) {
      expect(parseSecret(other)).toBeNull()
    }
  })
})

describe('a device name', () => {
  test('is trimmed and cut to 64 characters', () => {
    expect(cleanDeviceName('  ADA-PC ')).toBe('ADA-PC')
    expect(cleanDeviceName('x'.repeat(200))).toBe('x'.repeat(64))
    expect(cleanDeviceName('🎮'.repeat(80))).toBe('🎮'.repeat(64))
  })

  test('is Windows PC when nothing visible is left', () => {
    expect(cleanDeviceName('')).toBe('Windows PC')
    expect(cleanDeviceName(' \u0000\u200b\u202e ')).toBe('Windows PC')
    expect(cleanDeviceName('\u3164\u115f')).toBe('Windows PC')
  })

  test('has no characters that hide or turn the text around', () => {
    expect(cleanDeviceName('ADA\u202e\n-PC\u0000')).toBe('ADA-PC')
  })
})

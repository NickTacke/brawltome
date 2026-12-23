import { describe, expect, test } from 'bun:test'
import { accountApiSchema, createdApiKeySchema, newApiKeyInputSchema } from '../src'

const key = {
  id: '2f1b5ca7-0c73-4ac8-93ea-a22a663cb295',
  name: 'Tournament bot',
  prefix: 'bt_7Qm2x',
  createdAt: '2026-12-23T18:42:01.000Z',
  lastUsedAt: null,
}

const usage = [{ area: 'replays', dailyLimit: 100, recentDays: [{ day: '2026-12-23', used: 3 }] }]

describe('the api part of an account', () => {
  test('has its keys without the keys themselves', () => {
    const api = { keys: [key], usage }

    expect(accountApiSchema.parse(api)).toEqual(api as never)
    expect(accountApiSchema.safeParse({ keys: [{ ...key, secret: 'x' }], usage }).success).toBe(false)
  })

  test('carries the whole key only in the answer that made it', () => {
    const secret = `bt_${'a'.repeat(32)}`

    expect(createdApiKeySchema.safeParse({ secret, api: { keys: [key], usage } }).success).toBe(true)
    expect(createdApiKeySchema.safeParse({ secret: 'bt_short', api: { keys: [key], usage } }).success).toBe(false)
  })

  test('takes a name of up to 40 characters, without the spaces around it', () => {
    expect(newApiKeyInputSchema.parse({ name: '  Stream overlay ' })).toEqual({ name: 'Stream overlay' })

    for (const name of ['', '   ', 'a'.repeat(41), 'a\u0000b']) {
      expect(newApiKeyInputSchema.safeParse({ name }).success).toBe(false)
    }
  })
})

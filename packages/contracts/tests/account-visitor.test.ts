import { describe, expect, test } from 'bun:test'
import { accountPinnedPlayersSchema, accountSessionSchema, accountSignOutSchema } from '../src'

const account = {
  id: '2f1b5ca7-0c73-4ac8-93ea-a22a663cb295',
  displayName: 'Ada',
  avatarUrl: null,
  createdAt: '2026-08-09T18:42:01.000Z',
}

describe('account session', () => {
  test('answers anonymous for a visitor without a valid session', () => {
    expect(accountSessionSchema.parse({ status: 'anonymous' })).toEqual({ status: 'anonymous' })
  })

  test('answers the account and when its session ends', () => {
    const signedIn = { status: 'signedIn' as const, account, sessionExpiresAt: '2026-09-08T18:42:01.000Z' }

    expect(accountSessionSchema.parse(signedIn)).toEqual(signedIn)
  })

  test('always says when the session ends, so the site can keep the cookie in step', () => {
    const withoutEnd = { status: 'signedIn', account, sessionExpiresAt: null }

    expect(accountSessionSchema.safeParse(withoutEnd).success).toBe(false)
  })

  test('never carries a session token', () => {
    const withToken = { status: 'signedIn', account, sessionExpiresAt: '2026-09-08T18:42:01.000Z', sessionToken: 'raw' }

    expect(accountSessionSchema.safeParse(withToken).success).toBe(false)
  })

  test('accepts an avatar url and refuses non-UTC timestamps and stored-only fields', () => {
    const sessionExpiresAt = '2026-09-08T18:42:01.000Z'
    const withAvatar = { ...account, avatarUrl: 'https://cdn.discordapp.com/avatar.png' }

    expect(accountSessionSchema.parse({ status: 'signedIn', account: withAvatar, sessionExpiresAt })).toMatchObject({
      account: { avatarUrl: 'https://cdn.discordapp.com/avatar.png' },
    })

    const offsetCreatedAt = { ...account, createdAt: '2026-08-09T19:42:01+01:00' }
    const withProvider = { ...account, providerAccountId: 'discord-42' }

    for (const invalid of [offsetCreatedAt, withProvider]) {
      expect(accountSessionSchema.safeParse({ status: 'signedIn', account: invalid, sessionExpiresAt }).success).toBe(
        false,
      )
    }
  })
})

describe('account pinned players', () => {
  test('lists bookmarks in their order', () => {
    const pins = [
      { brawlhallaId: 7, order: 0, pinnedAt: '2026-08-09T18:42:01.000Z' },
      { brawlhallaId: 9, order: 1, pinnedAt: '2026-08-10T18:42:01.000Z' },
    ]

    expect(accountPinnedPlayersSchema.parse(pins)).toEqual(pins)
  })

  test('refuses ids outside the player id range and unknown fields', () => {
    const pinnedAt = '2026-08-09T18:42:01.000Z'

    expect(accountPinnedPlayersSchema.safeParse([{ brawlhallaId: 0, order: 0, pinnedAt }]).success).toBe(false)
    expect(accountPinnedPlayersSchema.safeParse([{ brawlhallaId: 7, order: 0, pinnedAt, x: 1 }]).success).toBe(false)
  })

  test('reads accounts that pinned more than 20 before the limit, up to 100', () => {
    const pinsOf = (count: number) =>
      Array.from({ length: count }, (_, index) => ({
        brawlhallaId: index + 1,
        order: index,
        pinnedAt: '2026-08-09T18:42:01.000Z',
      }))

    expect(accountPinnedPlayersSchema.parse(pinsOf(21))).toHaveLength(21)
    expect(accountPinnedPlayersSchema.safeParse(pinsOf(101)).success).toBe(false)
  })
})

describe('account sign out', () => {
  test('answers that the session is gone', () => {
    expect(accountSignOutSchema.parse({ status: 'signedOut' })).toEqual({ status: 'signedOut' })
  })
})

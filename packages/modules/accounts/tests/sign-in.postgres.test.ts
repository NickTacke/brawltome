import { afterEach, beforeEach, describe, expect, test } from 'bun:test'
import type { TestDatabase } from '@brawltome/foundation/testing'
import { createTestDatabase } from '@brawltome/foundation/testing'
import { createPostgresAccounts } from '../index'
import { accountsTestModules } from '../testing'

let database: TestDatabase
let runtime: ReturnType<typeof createPostgresAccounts>

// a fresh database per test, because the race test counts every row in the tables
beforeEach(async () => {
  database = await createTestDatabase({ label: 'accounts_sign_in', modules: accountsTestModules })
  runtime = createPostgresAccounts(database)
}, 30_000)

afterEach(async () => {
  await database?.drop()
})

describe('Discord sign-in PostgreSQL', () => {
  test('creates one account without orphans when the same user signs in at the same moment', async () => {
    const results = await Promise.all(
      Array.from({ length: 8 }, (_, index) =>
        runtime.accounts.signInWithDiscord({
          providerAccountId: 'discord-race',
          displayName: `Ada ${index}`,
          avatarHash: null,
        }),
      ),
    )

    expect(new Set(results.map(({ account }) => account.id)).size).toBe(1)
    const accountId = results[0].account.id

    expect(await runtime.accounts.authenticate(results[0].sessionToken)).toMatchObject({
      status: 'signedIn',
      account: { id: accountId },
    })

    const [{ user_count, identity_count, session_count }] = await database.sql<
      Array<{ user_count: number; identity_count: number; session_count: number }>
    >`
      SELECT
        (SELECT count(*)::int FROM accounts.users) AS user_count,
        (SELECT count(*)::int FROM accounts.oauth_identities) AS identity_count,
        (SELECT count(*)::int FROM accounts.sessions) AS session_count
    `

    expect({ user_count, identity_count, session_count }).toEqual({
      user_count: 1,
      identity_count: 1,
      session_count: 8,
    })
  }, 15_000)

  test('keeps the account and takes over a new name and avatar when a known user signs in', async () => {
    const first = await runtime.accounts.signInWithDiscord({
      providerAccountId: 'discord-known',
      displayName: 'Ada',
      avatarHash: 'old-avatar',
    })

    const second = await runtime.accounts.signInWithDiscord({
      providerAccountId: 'discord-known',
      displayName: 'Ada Updated',
      avatarHash: 'new-avatar',
    })

    expect(second.account).toEqual({
      ...first.account,
      displayName: 'Ada Updated',
      avatarUrl: 'https://cdn.discordapp.com/avatars/discord-known/new-avatar.png',
    })

    expect(await runtime.accounts.authenticate(second.sessionToken)).toMatchObject({
      status: 'signedIn',
      account: second.account,
    })
  })
})

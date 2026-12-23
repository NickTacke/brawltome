import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'bun:test'
import { createPostgresAccounts } from '@brawltome/accounts'
import { accountsTestModules } from '@brawltome/accounts/testing'
import type { TestDatabase } from '@brawltome/foundation/testing'
import { createTestDatabase } from '@brawltome/foundation/testing'
import type { ApiKey } from '../index'
import {
  apiKeysModule,
  authenticateKey,
  createAccountKey,
  createSiteKey,
  DEFAULT_REQUEST_LIMIT_PER_WINDOW,
  deleteAccountKey,
  findAccountClientId,
  listAccountKeys,
  listSiteKeys,
  lockApiClient,
  MAX_ACCOUNT_KEYS,
  revokeSiteKey,
  SiteHasKeyError,
  setSiteRequestLimit,
  TooManyKeysError,
} from '../index'

const connectionString = process.env.DATABASE_URL

describe.skipIf(!connectionString)('api keys', () => {
  let database: TestDatabase
  let signIns = 0

  beforeAll(async () => {
    database = await createTestDatabase({ label: 'api_keys', modules: [...accountsTestModules, apiKeysModule] })
  }, 30_000)

  afterAll(async () => {
    await database?.drop()
  }, 20_000)

  beforeEach(async () => {
    await database.sql`TRUNCATE api_keys.keys, api_keys.clients`
  })

  async function makeAccount(): Promise<string> {
    signIns += 1

    const profile = { providerAccountId: `discord-${signIns}`, displayName: 'Ada', avatarHash: null }
    const { account } = await createPostgresAccounts(database).accounts.signInWithDiscord(profile)

    return account.id
  }

  function makeSiteKey(site: string, requestLimitPerWindow = 100) {
    return database.sql.begin((transaction) => createSiteKey(transaction, { site, requestLimitPerWindow }))
  }

  async function onlyKeyId(accountId: string): Promise<string> {
    const [key] = await listAccountKeys(database.sql, accountId)

    if (!key) {
      throw new Error(`account ${accountId} has no key`)
    }

    return key.id
  }

  async function readLastUse(accountId: string): Promise<number | null> {
    const [key] = await listAccountKeys(database.sql, accountId)

    return key?.lastUsedAt?.getTime() ?? null
  }

  describe('a key', () => {
    test('that is malformed or was never made is unknown', async () => {
      expect(await authenticateKey(database.sql, undefined)).toEqual({ status: 'unknown' })
      expect(await authenticateKey(database.sql, 'bt_short')).toEqual({ status: 'unknown' })
      expect(await authenticateKey(database.sql, `bt_${'a'.repeat(32)}`)).toEqual({ status: 'unknown' })
    })

    test('is stored as a hash only', async () => {
      const key = await createAccountKey(database.sql, await makeAccount(), 'Bot')
      const rows = await database.sql`SELECT * FROM api_keys.keys`

      expect(JSON.stringify(rows)).not.toContain(key.slice(8))
    })

    test('notes when it was last used, at most once a minute', async () => {
      const accountId = await makeAccount()
      const key = await createAccountKey(database.sql, accountId, 'Bot')

      expect(await readLastUse(accountId)).toBeNull()

      await authenticateKey(database.sql, key)

      const first = await readLastUse(accountId)

      await authenticateKey(database.sql, key)

      expect(first).toBeNumber()
      expect(await readLastUse(accountId)).toBe(first)

      await database.sql`UPDATE api_keys.keys SET last_used_at = last_used_at - interval '2 minutes'`

      const longAgo = await readLastUse(accountId)

      await authenticateKey(database.sql, key)

      expect(await readLastUse(accountId)).toBeGreaterThan(longAgo ?? Number.POSITIVE_INFINITY)
    })
  })

  describe('an account', () => {
    test('without keys has none, and is no client yet', async () => {
      const accountId = await makeAccount()

      expect(await listAccountKeys(database.sql, accountId)).toEqual([])
      expect(await findAccountClientId(database.sql, accountId)).toBeNull()
    })

    test('is one client with all its keys', async () => {
      const accountId = await makeAccount()
      const first = await createAccountKey(database.sql, accountId, 'Bot')
      const second = await createAccountKey(database.sql, accountId, 'Website')
      const clientId = await findAccountClientId(database.sql, accountId)

      const client = { id: clientId, requestLimitPerWindow: DEFAULT_REQUEST_LIMIT_PER_WINDOW }

      expect(await authenticateKey(database.sql, first)).toMatchObject({ status: 'active', client })
      expect(await authenticateKey(database.sql, second)).toMatchObject({ status: 'active', client })

      expect(await listAccountKeys(database.sql, accountId)).toMatchObject([
        { name: 'Bot', prefix: first.slice(0, 8) },
        { name: 'Website', prefix: second.slice(0, 8) },
      ])
    })

    test('can have five keys, also when they are made at the same moment', async () => {
      const accountId = await makeAccount()

      const made = await Promise.allSettled(
        Array.from({ length: MAX_ACCOUNT_KEYS + 3 }, (_, index) =>
          createAccountKey(database.sql, accountId, `Key ${index}`),
        ),
      )

      const refused = made.filter((result) => result.status === 'rejected')

      expect(refused).toHaveLength(3)
      expect(refused.every((result) => result.reason instanceof TooManyKeysError)).toBe(true)
      expect(await listAccountKeys(database.sql, accountId)).toHaveLength(MAX_ACCOUNT_KEYS)

      await deleteAccountKey(database.sql, accountId, (await listAccountKeys(database.sql, accountId))[0]?.id ?? '')
      await createAccountKey(database.sql, accountId, 'Again')
    })

    test('deletes a key, and the key then answers that it was revoked', async () => {
      const accountId = await makeAccount()
      const key = await createAccountKey(database.sql, accountId, 'Bot')
      const keyId = await onlyKeyId(accountId)

      await deleteAccountKey(database.sql, accountId, keyId)
      await deleteAccountKey(database.sql, accountId, keyId)

      expect(await listAccountKeys(database.sql, accountId)).toEqual([])
      expect(await authenticateKey(database.sql, key)).toEqual({ status: 'revoked' })
    })

    test("can't delete another account's key", async () => {
      const owner = await makeAccount()
      const key = await createAccountKey(database.sql, owner, 'Bot')
      const other = await makeAccount()

      await createAccountKey(database.sql, other, 'Mine')
      await deleteAccountKey(database.sql, other, await onlyKeyId(owner))

      expect(await authenticateKey(database.sql, key)).toMatchObject({ status: 'active' })
    })

    test('leaves twenty deleted keys behind at most, the newest ones', async () => {
      const accountId = await makeAccount()
      const made: ApiKey[] = []

      for (let count = 0; count < 22; count++) {
        made.push(await createAccountKey(database.sql, accountId, 'Bot'))
        await deleteAccountKey(database.sql, accountId, await onlyKeyId(accountId))
      }

      const statuses: string[] = []

      for (const key of made) {
        statuses.push((await authenticateKey(database.sql, key)).status)
      }

      expect(statuses).toEqual(['unknown', 'unknown', ...Array.from({ length: 20 }, () => 'revoked')])
    })

    test('takes its keys along when it is deleted', async () => {
      const accountId = await makeAccount()
      const key = await createAccountKey(database.sql, accountId, 'Bot')

      await database.sql`DELETE FROM accounts.users WHERE id = ${accountId}`

      expect(await authenticateKey(database.sql, key)).toEqual({ status: 'unknown' })
    })
  })

  describe('an invited site', () => {
    test('has one live key at a time, and stays the same client with the next one', async () => {
      const { client, key } = await makeSiteKey('site-a')

      await expect(makeSiteKey('site-a', 400)).rejects.toBeInstanceOf(SiteHasKeyError)
      expect(await authenticateKey(database.sql, key)).toEqual({ status: 'active', client })

      expect(await revokeSiteKey(database.sql, 'site-a')).toBe(true)
      expect(await revokeSiteKey(database.sql, 'site-a')).toBe(false)
      expect(await authenticateKey(database.sql, key)).toEqual({ status: 'revoked' })

      const next = await makeSiteKey('site-a', 400)

      expect(next.client).toEqual({ id: client.id, requestLimitPerWindow: 400 })
      expect(await authenticateKey(database.sql, next.key)).toEqual({ status: 'active', client: next.client })
    })

    test('gets another request limit only while it has a live key', async () => {
      const { client } = await makeSiteKey('site-a')

      expect(await setSiteRequestLimit(database.sql, 'site-a', 450)).toEqual({ ...client, requestLimitPerWindow: 450 })
      expect(await setSiteRequestLimit(database.sql, 'site-a', undefined)).toMatchObject({ requestLimitPerWindow: 450 })
      expect(await setSiteRequestLimit(database.sql, 'site-b', 450)).toBeNull()

      await revokeSiteKey(database.sql, 'site-a')

      expect(await setSiteRequestLimit(database.sql, 'site-a', 10)).toBeNull()
    })

    test('is listed with every key it had, and accounts are not', async () => {
      const { client, key } = await makeSiteKey('site-a')

      await revokeSiteKey(database.sql, 'site-a')

      const next = await makeSiteKey('site-a')

      await createAccountKey(database.sql, await makeAccount(), 'Bot')

      expect(await listSiteKeys(database.sql)).toMatchObject([
        { clientId: client.id, site: 'site-a', prefix: key.slice(0, 8), isRevoked: true },
        { clientId: client.id, site: 'site-a', prefix: next.key.slice(0, 8), isRevoked: false },
      ])
    })
  })

  test('a locked client is one at a time, and one that is gone fails', async () => {
    const { client } = await makeSiteKey('site-a')
    const order: string[] = []
    const locked = Promise.withResolvers<void>()

    const first = database.sql.begin(async (transaction) => {
      await lockApiClient(transaction, client.id)
      locked.resolve()
      await Bun.sleep(50)
      order.push('first')
    })

    await locked.promise

    const second = database.sql.begin(async (transaction) => {
      await lockApiClient(transaction, client.id)
      order.push('second')
    })

    await Promise.all([first, second])

    expect(order).toEqual(['first', 'second'])

    const gone = database.sql.begin((transaction) => lockApiClient(transaction, crypto.randomUUID()))

    await expect(gone).rejects.toThrow('its account was deleted')
  })
})

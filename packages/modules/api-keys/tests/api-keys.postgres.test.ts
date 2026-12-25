import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'bun:test'
import { createPostgresAccounts } from '@brawltome/accounts'
import type { TestDatabase } from '@brawltome/foundation/testing'
import { createTestDatabase } from '@brawltome/foundation/testing'
import { createAccountKey, deleteAccountKey, findAccountClientId, listAccountKeys } from '../db/account-keys'
import { MAX_ACCOUNT_KEYS, TooManyKeysError } from '../domain/clients'
import type { ApiKey } from '../domain/keys'
import type { ApiClient } from '../index'
import {
  authenticateKey,
  createSiteKey,
  DEFAULT_REQUEST_LIMIT_PER_WINDOW,
  KeyRevokedError,
  listSiteKeys,
  lockApiClient,
  revokeSiteKey,
  SiteHasKeyError,
  setSiteRequestLimit,
} from '../index'
import { apiKeysTestModules } from './test-modules'

const connectionString = process.env.DATABASE_URL

describe.skipIf(!connectionString)('api keys', () => {
  let database: TestDatabase
  let signIns = 0

  beforeAll(async () => {
    database = await createTestDatabase({ label: 'api_keys', modules: apiKeysTestModules })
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
      const { key } = await createAccountKey(database.sql, await makeAccount(), 'Bot')
      const rows = await database.sql`SELECT * FROM api_keys.keys`

      expect(JSON.stringify(rows)).not.toContain(key.slice(8))
    })

    test('notes when it was last used, at most once a minute', async () => {
      const accountId = await makeAccount()
      const { key } = await createAccountKey(database.sql, accountId, 'Bot')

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

    test('writes its last use once for many requests at the same moment', async () => {
      const accountId = await makeAccount()
      const { key } = await createAccountKey(database.sql, accountId, 'Bot')
      const locked = Promise.withResolvers<void>()

      // holds the row until every request has read that its use isn't noted yet
      const holder = database.sql.begin(async (transaction) => {
        await transaction`SELECT id FROM api_keys.keys FOR UPDATE`
        locked.resolve()
        await Bun.sleep(100)
        await transaction`UPDATE api_keys.keys SET last_used_at = clock_timestamp() - interval '30 seconds'`
      })

      await locked.promise
      await Promise.all([holder, ...Array.from({ length: 3 }, () => authenticateKey(database.sql, key))])

      expect(await readLastUse(accountId)).toBeLessThan(Date.now() - 20_000)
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
      const { key: first } = await createAccountKey(database.sql, accountId, 'Bot')
      const { key: second, keys } = await createAccountKey(database.sql, accountId, 'Website')
      const clientId = await findAccountClientId(database.sql, accountId)

      const client = { id: clientId ?? '', requestLimitPerWindow: DEFAULT_REQUEST_LIMIT_PER_WINDOW }

      expect(keys.map(({ name }) => name)).toEqual(['Bot', 'Website'])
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
      const { key } = await createAccountKey(database.sql, accountId, 'Bot')
      const keyId = await onlyKeyId(accountId)

      await deleteAccountKey(database.sql, accountId, keyId)
      await deleteAccountKey(database.sql, accountId, keyId)

      expect(await listAccountKeys(database.sql, accountId)).toEqual([])
      expect(await authenticateKey(database.sql, key)).toEqual({ status: 'revoked' })
    })

    test("can't delete another account's key", async () => {
      const owner = await makeAccount()
      const { key } = await createAccountKey(database.sql, owner, 'Bot')
      const other = await makeAccount()

      await createAccountKey(database.sql, other, 'Mine')
      await deleteAccountKey(database.sql, other, await onlyKeyId(owner))

      expect(await authenticateKey(database.sql, key)).toMatchObject({ status: 'active' })
    })

    test('leaves twenty deleted keys behind at most, the newest ones', async () => {
      const accountId = await makeAccount()
      const made: ApiKey[] = []

      for (let count = 0; count < 22; count++) {
        made.push((await createAccountKey(database.sql, accountId, 'Bot')).key)
        await deleteAccountKey(database.sql, accountId, await onlyKeyId(accountId))
      }

      const statuses: string[] = []

      for (const key of made) {
        statuses.push((await authenticateKey(database.sql, key)).status)
      }

      expect(statuses).toEqual(['unknown', 'unknown', ...Array.from({ length: 20 }, () => 'revoked')])

      // also when several go at the same moment
      for (let count = 0; count < MAX_ACCOUNT_KEYS; count++) {
        await createAccountKey(database.sql, accountId, 'Bot')
      }

      const live = await listAccountKeys(database.sql, accountId)

      await Promise.all(live.map(({ id }) => deleteAccountKey(database.sql, accountId, id)))

      expect(await database.sql`SELECT id FROM api_keys.keys`).toHaveLength(20)
    })

    test('takes its keys along when it is deleted', async () => {
      const accountId = await makeAccount()
      const { key } = await createAccountKey(database.sql, accountId, 'Bot')

      await database.sql`DELETE FROM accounts.users WHERE id = ${accountId}`

      expect(await authenticateKey(database.sql, key)).toEqual({ status: 'unknown' })
    })
  })

  describe('an invited site', () => {
    test('has one live key at a time, and stays the same client with the next one', async () => {
      const { clientId, key } = await makeSiteKey('site-a')
      const active = { status: 'active', client: { id: clientId, requestLimitPerWindow: 100 } } as const

      expect(await authenticateKey(database.sql, key)).toMatchObject(active)

      await database.sql.begin(async (transaction) => {
        const second = createSiteKey(transaction, { site: 'site-a', requestLimitPerWindow: 400 })

        await expect(second).rejects.toBeInstanceOf(SiteHasKeyError)
      })

      expect(await authenticateKey(database.sql, key)).toMatchObject(active)

      expect(await revokeSiteKey(database.sql, 'site-a')).toBe(true)
      expect(await revokeSiteKey(database.sql, 'site-a')).toBe(false)
      expect(await revokeSiteKey(database.sql, 'site-b')).toBe(false)
      expect(await authenticateKey(database.sql, key)).toEqual({ status: 'revoked' })

      const next = await makeSiteKey('site-a', 400)

      expect(next.clientId).toBe(clientId)

      expect(await authenticateKey(database.sql, next.key)).toMatchObject({
        status: 'active',
        client: { id: clientId, requestLimitPerWindow: 400 },
      })
    })

    test('gets another request limit only while it has a live key', async () => {
      const { clientId } = await makeSiteKey('site-a')

      expect(await setSiteRequestLimit(database.sql, 'site-a', 450)).toEqual({ clientId, requestLimitPerWindow: 450 })
      expect(await setSiteRequestLimit(database.sql, 'site-a', undefined)).toMatchObject({ requestLimitPerWindow: 450 })
      expect(await setSiteRequestLimit(database.sql, 'site-b', 450)).toBeNull()

      await revokeSiteKey(database.sql, 'site-a')

      expect(await setSiteRequestLimit(database.sql, 'site-a', 10)).toBeNull()
    })

    test('is listed with every key it had, and accounts are not', async () => {
      const { clientId, key } = await makeSiteKey('site-a')

      await revokeSiteKey(database.sql, 'site-a')

      const next = await makeSiteKey('site-a')

      await createAccountKey(database.sql, await makeAccount(), 'Bot')

      expect(await listSiteKeys(database.sql)).toMatchObject([
        { clientId, site: 'site-a', prefix: key.slice(0, 8), isRevoked: true },
        { clientId, site: 'site-a', prefix: next.key.slice(0, 8), isRevoked: false },
      ])
    })
  })

  describe('a locked client', () => {
    async function authenticate(key: ApiKey): Promise<ApiClient> {
      const authentication = await authenticateKey(database.sql, key)

      if (authentication.status !== 'active') {
        throw new Error(`expected a live key, got ${authentication.status}`)
      }

      return authentication.client
    }

    // takes the lock and gives it back when release is called
    async function holdLock(client: ApiClient) {
      const locked = Promise.withResolvers<void>()
      const released = Promise.withResolvers<void>()

      const holder = database.sql.begin(async (transaction) => {
        await lockApiClient(transaction, client)
        locked.resolve()
        await released.promise
      })

      await locked.promise

      return async () => {
        released.resolve()
        await holder
      }
    }

    function lockOnce(client: ApiClient) {
      return database.sql.begin((transaction) => lockApiClient(transaction, client))
    }

    test('is locked by one request at a time', async () => {
      const client = await authenticate((await makeSiteKey('site-a')).key)
      const release = await holdLock(client)
      let isSecondThrough = false

      const second = lockOnce(client).then(() => {
        isSecondThrough = true
      })

      await Bun.sleep(50)

      expect(isSecondThrough).toBe(false)

      await release()
      await second
    })

    test('refuses a key that was deleted since the request came in', async () => {
      const accountId = await makeAccount()
      const client = await authenticate((await createAccountKey(database.sql, accountId, 'Bot')).key)

      await createAccountKey(database.sql, accountId, 'Another')
      await deleteAccountKey(database.sql, accountId, client.keyId)

      await expect(lockOnce(client)).rejects.toBeInstanceOf(KeyRevokedError)
    })

    test('refuses a key of an account that was deleted', async () => {
      const accountId = await makeAccount()
      const client = await authenticate((await createAccountKey(database.sql, accountId, 'Bot')).key)

      await database.sql`DELETE FROM accounts.users WHERE id = ${accountId}`

      await expect(lockOnce(client)).rejects.toBeInstanceOf(KeyRevokedError)
    })

    test('keeps its key until the request is done', async () => {
      const client = await authenticate((await makeSiteKey('site-a')).key)
      const release = await holdLock(client)
      let isRevoked = false

      const revoke = revokeSiteKey(database.sql, 'site-a').then(() => {
        isRevoked = true
      })

      await Bun.sleep(50)

      expect(isRevoked).toBe(false)

      await release()
      await revoke
    })
  })
})

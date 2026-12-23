import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { randomUUID } from 'node:crypto'
import { createPostgresAccounts } from '@brawltome/accounts'
import { apiKeysTestModules } from '@brawltome/api-keys/testing'
import type { AccountApiContract } from '@brawltome/contracts'
import { accountApiSchema, createdApiKeySchema } from '@brawltome/contracts'
import type { TestDatabase } from '@brawltome/foundation/testing'
import { createTestDatabase, silentLogger } from '@brawltome/foundation/testing'
import { readReplayUsage, replayApiModule } from '@brawltome/replay-api'
import { replaysModule } from '@brawltome/replays'
import { createMemoryObjectStore } from '@brawltome/replays/testing'
import { createTelemetry } from '@brawltome/telemetry'
import { Hono } from 'hono'
import { createOrpcRoutes } from '../src/orpc/mount'
import { createOrpcRouter } from '../src/orpc/router'

const connectionString = process.env.DATABASE_URL
const secret = 'orpc-account-api-test-secret'
const modules = [...apiKeysTestModules, replaysModule, replayApiModule] as const

type SiteCall = { method?: string; body?: unknown; internalSecret?: string }

describe.skipIf(!connectionString)('the api keys of an account over http', () => {
  let database: TestDatabase
  let app: Hono

  beforeAll(async () => {
    database = await createTestDatabase({ label: 'orpc_account_api', modules })

    const runtime = {
      database,
      logger: silentLogger,
      replays: { files: createMemoryObjectStore(), art: null, operatorAccountIds: [], isOpen: false },
      apiKeys: {
        admitClient: async () => ({ outcome: 'admitted' }) as const,
        usageReaders: [(clientId: string | null) => readReplayUsage(database.sql, clientId)],
      },
    }

    app = new Hono()

    app.route(
      '/',
      createOrpcRoutes({
        telemetry: createTelemetry({ service: 'api', drainIntervalMs: 0 }),
        router: createOrpcRouter(modules, runtime, {}),
        internalSecret: secret,
      }),
    )
  }, 30_000)

  afterAll(async () => {
    await database?.drop()
  })

  async function signIn(): Promise<string> {
    const profile = { providerAccountId: randomUUID(), displayName: 'Ada', avatarHash: null }

    return (await createPostgresAccounts(database).accounts.signInWithDiscord(profile)).sessionToken
  }

  // what the site's api client sends for a visitor
  function callAsSite(sessionToken: string, path: string, call: SiteCall = {}): Promise<Response> {
    const headers: Record<string, string> = {
      'x-internal-secret': call.internalSecret ?? secret,
      'x-visitor-session': sessionToken,
      'content-type': 'application/json',
    }

    const init = { method: call.method ?? 'GET', headers, body: call.body ? JSON.stringify(call.body) : undefined }

    return Promise.resolve(app.fetch(new Request(`http://api.test/v1/account/api${path}`, init)))
  }

  async function readAccountApi(sessionToken: string): Promise<AccountApiContract> {
    return accountApiSchema.parse(await (await callAsSite(sessionToken, '')).json())
  }

  async function makeKey(sessionToken: string, name: string) {
    const response = await callAsSite(sessionToken, '/keys', { method: 'POST', body: { name } })

    return createdApiKeySchema.parse(await response.json())
  }

  function sendReplay(key: string): Promise<Response> {
    const bytes = crypto.getRandomValues(new Uint8Array(40))
    const form = new FormData()

    bytes[0] = 0x78
    bytes[1] = 0xda
    form.append('file', new File([bytes], 'a.replay'))

    const headers = { authorization: `Bearer ${key}` }

    return Promise.resolve(
      app.fetch(new Request('http://api.test/v1/replay-api/parses', { method: 'POST', headers, body: form })),
    )
  }

  test('an account without a key has none, and sees what it may use', async () => {
    const api = await readAccountApi(await signIn())
    const today = new Date().toISOString().slice(0, 10)

    expect(api.keys).toEqual([])
    expect(api.usage).toMatchObject([{ area: 'replays', dailyLimit: 100 }])
    expect(api.usage[0]?.recentDays).toHaveLength(30)
    expect(api.usage[0]?.recentDays.at(-1)).toEqual({ day: today, used: 0 })
    expect(api.usage[0]?.recentDays.every(({ used }) => used === 0)).toBe(true)
  })

  test('a new key works at once, and two keys count together', async () => {
    const session = await signIn()
    const bot = await makeKey(session, 'Bot')
    const website = await makeKey(session, 'Website')

    expect(website.api.keys.map(({ name }) => name)).toEqual(['Bot', 'Website'])
    expect(bot.secret).toStartWith(bot.api.keys[0]?.prefix ?? 'no key')

    expect((await sendReplay(bot.secret)).status).toBe(200)
    expect((await sendReplay(website.secret)).status).toBe(200)

    const api = await readAccountApi(session)

    expect(api.usage[0]?.recentDays.at(-1)?.used).toBe(2)
    expect(api.keys.every(({ lastUsedAt }) => lastUsedAt !== null)).toBe(true)
  })

  test('all keys of an account share its 100 files a day', async () => {
    const session = await signIn()
    const bot = await makeKey(session, 'Bot')
    const website = await makeKey(session, 'Website')

    await database.sql`
      INSERT INTO replay_api.parses (client_id, digest)
      SELECT client_id, 'sha256:' || number FROM api_keys.keys, generate_series(1, 99) AS number
      WHERE id = ${bot.api.keys[0]?.id ?? ''}
    `

    expect((await sendReplay(bot.secret)).status).toBe(200)

    const refused = await sendReplay(website.secret)

    expect(refused.status).toBe(429)
    expect(await refused.json()).toMatchObject({ code: 'DAILY_LIMIT' })
  })

  test('a deleted key stops working, and deleting it twice is fine', async () => {
    const session = await signIn()
    const { secret: key, api } = await makeKey(session, 'Bot')
    const path = `/keys/${api.keys[0]?.id}`

    for (let count = 0; count < 2; count++) {
      const deleted = await callAsSite(session, path, { method: 'DELETE' })

      expect(accountApiSchema.parse(await deleted.json()).keys).toEqual([])
    }

    const refused = await sendReplay(key)

    expect(refused.status).toBe(401)
    expect(await refused.json()).toMatchObject({ code: 'KEY_REVOKED' })
  })

  test("one account can't see or delete another's key", async () => {
    const owner = await signIn()
    const other = await signIn()
    const { api } = await makeKey(owner, 'Bot')

    await makeKey(other, 'Mine')
    await callAsSite(other, `/keys/${api.keys[0]?.id}`, { method: 'DELETE' })

    expect((await readAccountApi(other)).keys.map(({ name }) => name)).toEqual(['Mine'])
    expect((await readAccountApi(owner)).keys.map(({ name }) => name)).toEqual(['Bot'])
  })

  test('a sixth key, a bad name and an id that is none are refused', async () => {
    const session = await signIn()

    for (let count = 1; count <= 5; count++) {
      await makeKey(session, `Key ${count}`)
    }

    const refused = [
      await callAsSite(session, '/keys', { method: 'POST', body: { name: 'Sixth' } }),
      await callAsSite(session, '/keys', { method: 'POST', body: { name: ' ' } }),
      await callAsSite(session, '/keys/abc', { method: 'DELETE' }),
    ]

    expect(refused.map(({ status }) => status)).toEqual([400, 400, 400])
    expect((await readAccountApi(session)).keys).toHaveLength(5)
  })

  test('only the site can call them, and only with a session', async () => {
    const session = await signIn()

    expect((await callAsSite(session, '', { internalSecret: 'wrong' })).status).toBe(403)
    expect((await callAsSite('made-up', '')).status).toBe(401)
    expect((await callAsSite('made-up', '/keys', { method: 'POST', body: { name: 'Bot' } })).status).toBe(401)
    expect((await callAsSite('made-up', `/keys/${randomUUID()}`, { method: 'DELETE' })).status).toBe(401)
  })
})

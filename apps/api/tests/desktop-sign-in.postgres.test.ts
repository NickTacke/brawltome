import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { randomUUID } from 'node:crypto'
import { createPostgresAccounts } from '@brawltome/accounts'
import { createSiteKey } from '@brawltome/api-keys'
import {
  accountSessionSchema,
  createdApiKeySchema,
  desktopLinkPollSchema,
  desktopLinkStartSchema,
  signedInPcsSchema,
} from '@brawltome/contracts'
import { createPostgresDesktopSignIn, desktopSignInModule } from '@brawltome/desktop-sign-in'
import type { TestDatabase } from '@brawltome/foundation/testing'
import { createTestDatabase, silentLogger } from '@brawltome/foundation/testing'
import { createMemoryObjectStore, replaysTestModules } from '@brawltome/replays/testing'
import { createTelemetry } from '@brawltome/telemetry'
import type { Hono } from 'hono'
import { readMinimumDesktopVersion } from '../src/desktop/desktop-version'
import { createOrpcRouter } from '../src/orpc/router'
import { createDesktopV1Routes } from '../src/routes/desktop-v1.routes'
import { fakeLobbyReads } from './fixtures/desktop-stored-data'
import { createRouterApp } from './fixtures/router-app'

const connectionString = process.env.DATABASE_URL
const secret = 'desktop-sign-in-test-secret'
const modules = [...replaysTestModules, desktopSignInModule] as const
const unlimited = { allow: () => true }

type Call = { method?: string; headers?: Record<string, string>; body?: unknown }

describe.skipIf(!connectionString)('signing the app in, from the app to the site and back', () => {
  let database: TestDatabase
  let app: Hono

  beforeAll(async () => {
    database = await createTestDatabase({ label: 'api_desktop_sign_in', modules })

    const runtime = {
      database,
      logger: silentLogger,
      replays: { files: createMemoryObjectStore(), art: null, operatorAccountIds: [], isOpen: true },
      apiKeys: { admitClient: async () => ({ outcome: 'admitted' }) as const, usageReaders: [] },
    }

    const desktopRoutes = createDesktopV1Routes({
      minimumVersion: readMinimumDesktopVersion('0.2.0'),
      lobbyReads: fakeLobbyReads({}).reads,
      readValhallanList: async () => ({ oneVsOne: [], fixedTwoVsTwoTeams: [], soloTwoVsTwo: [] }),
      refresher: { isBudgetOpen: async () => false, request: async () => false },
      limiter: unlimited,
      desktopSignIn: createPostgresDesktopSignIn(database),
      siteOrigin: 'https://brawltome.app',
      canUpload: () => true,
      replays: null,
      linkLimiter: unlimited,
      tokenLimiter: unlimited,
      tokenAddressLimiter: unlimited,
      telemetry: createTelemetry({ service: 'api', drainIntervalMs: 0 }),
    })

    app = createRouterApp({ router: createOrpcRouter(modules, runtime, {}), internalSecret: secret })
    app.route('/desktop/v1', desktopRoutes)
  }, 30_000)

  afterAll(async () => {
    await database?.drop()
  }, 20_000)

  function send(path: string, { method = 'GET', headers = {}, body }: Call = {}): Promise<Response> {
    const init = {
      method,
      headers: { 'content-type': 'application/json', ...headers },
      body: body === undefined ? undefined : JSON.stringify(body),
    }

    return Promise.resolve(app.fetch(new Request(`http://api.test${path}`, init)))
  }

  function sendAsApp(path: string, call: Call = {}): Promise<Response> {
    return send(`/desktop/v1${path}`, { ...call, headers: { 'x-desktop-version': '0.3.0', ...call.headers } })
  }

  // what the site's api client sends for a visitor
  function sendAsSite(sessionToken: string, path: string, call: Call = {}): Promise<Response> {
    const headers = { 'x-internal-secret': secret, 'x-visitor-session': sessionToken }

    return send(`/v1${path}`, { ...call, headers })
  }

  async function signInOnSite(): Promise<string> {
    const profile = { providerAccountId: randomUUID(), displayName: 'Ada', avatarHash: null }

    return (await createPostgresAccounts(database).accounts.signInWithDiscord(profile)).sessionToken
  }

  async function signInApp(sessionToken: string): Promise<string> {
    const started = await sendAsApp('/link', { method: 'POST', body: { deviceName: 'ADA-PC' } })
    const { approveUrl, deviceSecret } = desktopLinkStartSchema.parse(await started.json())
    const code = new URL(approveUrl).searchParams.get('code')

    const session = accountSessionSchema.parse(await (await sendAsSite(sessionToken, '/account')).json())
    const accountId = session.status === 'signedIn' ? session.account.id : undefined

    await sendAsSite(sessionToken, '/account/desktop-link/approve', { method: 'POST', body: { code, accountId } })

    const poll = await sendAsApp('/link/token', { method: 'POST', body: { deviceSecret } })
    const { token } = desktopLinkPollSchema.parse(await poll.json())

    return token ?? 'no token'
  }

  function readSession(token: string): Promise<Response> {
    return sendAsApp('/session', { headers: { authorization: `Bearer ${token}` } })
  }

  test('the app gets a token, uses it and is signed out from the account page', async () => {
    const session = await signInOnSite()
    const token = await signInApp(session)

    expect(await (await readSession(token)).json()).toEqual({ account: { name: 'Ada' }, canUpload: true })

    const [pc] = signedInPcsSchema.parse(await (await sendAsSite(session, '/account/desktop-tokens')).json())

    expect(pc?.deviceName).toBe('ADA-PC')

    const signedOut = await sendAsSite(session, '/account/desktop-tokens/sign-out', {
      method: 'POST',
      body: { tokenId: pc?.tokenId },
    })

    expect(await signedOut.json()).toEqual({ isSignedOut: true })
    expect((await readSession(token)).status).toBe(401)
  })

  test('the app signs itself out, and the pc leaves the account page', async () => {
    const session = await signInOnSite()
    const authorization = `Bearer ${await signInApp(session)}`

    expect((await sendAsApp('/session/sign-out', { method: 'POST', headers: { authorization } })).status).toBe(204)
    expect((await sendAsApp('/session', { headers: { authorization } })).status).toBe(401)
    expect(await (await sendAsSite(session, '/account/desktop-tokens')).json()).toEqual([])
  })

  test("the app's token is no session of the site", async () => {
    const token = await signInApp(await signInOnSite())
    const account = await sendAsSite(token, '/account')

    expect(accountSessionSchema.parse(await account.json())).toEqual({ status: 'anonymous' })
    expect((await sendAsSite(token, '/account/desktop-tokens')).status).toBe(401)
    expect((await sendAsSite(token, '/account/api')).status).toBe(401)
  })

  test("the app's token is no api key", async () => {
    const authorization = `Bearer ${await signInApp(await signInOnSite())}`
    const path = `/v1/replays/${randomUUID()}`
    const { key } = await database.sql.begin((sql) => createSiteKey(sql, { site: 'test', requestLimitPerWindow: 100 }))

    expect((await send(path, { headers: { authorization } })).status).toBe(401)
    // the same address with a key gets past that, so the 401 is about the token
    expect((await send(path, { headers: { authorization: `Bearer ${key}` } })).status).not.toBe(401)
  })

  test('a session of the site and an api key are no token of the app', async () => {
    const session = await signInOnSite()
    const made = await sendAsSite(session, '/account/api/keys', { method: 'POST', body: { name: 'Bot' } })
    const { secret: key } = createdApiKeySchema.parse(await made.json())

    for (const other of [session, key]) {
      expect((await readSession(other)).status).toBe(401)
    }

    const cookie = `brawltome_session=${session}`

    expect((await sendAsApp('/session', { headers: { cookie } })).status).toBe(401)
  })
})

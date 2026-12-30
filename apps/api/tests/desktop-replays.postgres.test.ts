import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'bun:test'
import { randomUUID } from 'node:crypto'
import { createPostgresAccounts } from '@brawltome/accounts'
import { desktopReplaySchema } from '@brawltome/contracts'
import type { TestDatabase } from '@brawltome/foundation/testing'
import { createTestDatabase, silentLogger } from '@brawltome/foundation/testing'
import type { ObjectStore } from '@brawltome/replays'
import { MAX_PENDING_PER_ACCOUNT, MAX_REPLAY_BYTES } from '@brawltome/replays'
import { createMemoryObjectStore, replaysTestModules } from '@brawltome/replays/testing'
import { createTelemetry } from '@brawltome/telemetry'
import { createDesktopReplays } from '../src/desktop/desktop-replays'
import { createDesktopReplayRoutes } from '../src/desktop/replay-routes'
import { ada, desktopToken, fakeDesktopSignIn } from './fixtures/desktop-sign-in'

const connectionString = process.env.DATABASE_URL
const unlimited = { allow: () => true }
const authorization = `Bearer ${desktopToken}`
const modifiedMs = Date.UTC(2026, 10, 5, 18, 30)

type Options = { objectStore?: ObjectStore; canUpload?: boolean; hasStore?: boolean; tokenLimiter?: typeof unlimited }
type Sent = {
  bytes?: Uint8Array<ArrayBuffer> | ReadableStream
  query?: Record<string, string>
  headers?: Record<string, string>
}

function someReplay(byteSize = 64): Uint8Array<ArrayBuffer> {
  const bytes = crypto.getRandomValues(new Uint8Array(byteSize))

  bytes.set([0x78, 0xda])

  return bytes
}

describe.skipIf(!connectionString)('sending replays from the app', () => {
  let database: TestDatabase

  beforeAll(async () => {
    database = await createTestDatabase({ label: 'api_desktop_replays', modules: replaysTestModules })

    await database.sql`INSERT INTO accounts.users (id) VALUES (${ada.id})`
  }, 30_000)

  afterAll(async () => {
    await database?.drop()
  }, 20_000)

  beforeEach(async () => {
    await database.sql`DELETE FROM replays.uploads`
  })

  function createApp(options: Options = {}) {
    const { accounts } = createPostgresAccounts(database)
    const objectStore = options.objectStore ?? createMemoryObjectStore()
    const replays = createDesktopReplays({ database, objectStore, artStore: null, accounts, logger: silentLogger }, [])

    const routes = createDesktopReplayRoutes({
      minimumVersion: { major: 0, minor: 3, patch: 0 },
      desktopSignIn: fakeDesktopSignIn().desktopSignIn,
      canUpload: () => options.canUpload ?? true,
      replays: options.hasStore === false ? null : replays,
      tokenLimiter: options.tokenLimiter ?? unlimited,
      tokenAddressLimiter: unlimited,
      telemetry: createTelemetry({ service: 'api', drainIntervalMs: 0 }),
    })

    const appHeaders = { 'x-desktop-version': '0.3.0', authorization }

    return {
      send: ({ bytes = someReplay(), query = { fileName: 'a.replay' }, headers = {} }: Sent = {}) =>
        routes.request(`/replays?${new URLSearchParams(query)}`, {
          method: 'POST',
          headers: { ...appHeaders, ...headers },
          body: bytes,
        }),
      read: (uploadId: string, headers: Record<string, string> = {}) =>
        routes.request(`/replays/${uploadId}`, { headers: { ...appHeaders, ...headers } }),
    }
  }

  async function countUploads(): Promise<number> {
    const [row] = await database.sql<Array<{ count: number }>>`SELECT count(*)::int AS count FROM replays.uploads`

    return row?.count ?? 0
  }

  test('a file is queued as sent by the app, with its name and time, and can be asked after', async () => {
    const app = createApp()
    const query = { fileName: '[11.00] Fangwild (2).replay', lastModifiedMs: String(modifiedMs) }
    const sent = await app.send({ query })

    expect(sent.status).toBe(200)

    const replay = desktopReplaySchema.parse(await sent.json())

    expect(replay).toEqual({
      uploadId: expect.any(String),
      status: 'waiting',
      matchId: null,
      rejection: null,
      canSendAgain: false,
    })

    expect(await (await app.read(replay.uploadId ?? '')).json()).toEqual(replay)

    const [upload] = await database.sql<Array<Record<string, unknown>>>`
      SELECT account_id, file_name, played_at, by_app, by_operator FROM replays.uploads
    `

    expect(upload).toEqual({
      account_id: ada.id,
      file_name: query.fileName,
      played_at: new Date(modifiedMs),
      by_app: true,
      by_operator: false,
    })
  })

  test('a file sent again after a lost answer is the same upload', async () => {
    const app = createApp()
    const bytes = someReplay()
    const first = await (await app.send({ bytes })).json()

    expect(await (await app.send({ bytes })).json()).toEqual(first)
    expect(await countUploads()).toBe(1)
  })

  test('a file that is no replay is refused with its reason', async () => {
    const sent = await createApp().send({ bytes: new TextEncoder().encode('hello') })

    expect(sent.status).toBe(200)

    expect(await sent.json()).toEqual({
      uploadId: null,
      status: 'rejected',
      matchId: null,
      rejection: 'not-a-replay',
      canSendAgain: false,
    })
  })

  test('a file as big as allowed passes, one byte more and a missing name do not', async () => {
    const app = createApp()

    expect((await app.send({ bytes: someReplay(MAX_REPLAY_BYTES) })).status).toBe(200)

    for (const refused of [
      await app.send({ bytes: someReplay(MAX_REPLAY_BYTES + 1) }),
      await app.send({ query: {} }),
    ]) {
      expect(refused.status).toBe(400)
      expect(await refused.json()).toEqual({ error: 'invalid_request' })
    }

    expect(await countUploads()).toBe(1)
  })

  test('a refusal that may pass says so, and the file is then queued again', async () => {
    const app = createApp()
    const bytes = someReplay()
    const { uploadId } = desktopReplaySchema.parse(await (await app.send({ bytes })).json())

    for (const [code, canSendAgain] of [
      ['unreadable', false],
      ['patch-not-supported', true],
    ] as const) {
      await database.sql`
        UPDATE replays.uploads SET status = 'rejected', rejection = jsonb_build_object('code', ${code}::text)
      `

      expect(await (await app.read(uploadId ?? '')).json()).toMatchObject({ rejection: code, canSendAgain })
      expect((await (await app.send({ bytes })).json()).status).toBe(canSendAgain ? 'waiting' : 'rejected')
    }
  })

  test('a file over a limit is refused for now', async () => {
    const app = createApp()

    for (let sent = 0; sent < MAX_PENDING_PER_ACCOUNT; sent++) {
      await app.send()
    }

    expect(await (await app.send()).json()).toMatchObject({ rejection: 'too-many-pending', canSendAgain: true })
  })

  test('an account sends one file at a time', async () => {
    const stored = Promise.withResolvers<void>()
    const reached = Promise.withResolvers<void>()

    const objectStore = {
      ...createMemoryObjectStore(),
      put: () => {
        reached.resolve()

        return stored.promise
      },
    }

    const app = createApp({ objectStore })
    const first = app.send()

    await reached.promise

    expect((await app.send()).status).toBe(429)

    stored.resolve()

    expect((await first).status).toBe(200)
    expect((await app.send()).status).toBe(200)
  })

  test('a connection that breaks on the way keeps nothing and is no error of the server', async () => {
    const broken = new ReadableStream({ pull: (controller) => controller.error(new Error('the connection broke')) })

    const headers = { 'content-length': '64' }

    expect((await createApp().send({ bytes: broken, headers })).status).toBe(400)
    expect(await countUploads()).toBe(0)
  })

  test('nothing is kept without a working token, from an old app or while uploads are closed', async () => {
    const answers = [
      await createApp().send({ headers: { authorization: 'Bearer made-up' } }),
      await createApp().send({ headers: { 'x-desktop-version': '0.2.1' } }),
      await createApp({ canUpload: false }).send(),
      await createApp({ hasStore: false }).send(),
      await createApp({ tokenLimiter: { allow: () => false } }).send(),
    ]

    expect(answers.map(({ status }) => status)).toEqual([401, 426, 403, 403, 429])
    expect(await countUploads()).toBe(0)
  })

  test('while the store is down the app is asked to come back, and nothing is recorded', async () => {
    const objectStore = { ...createMemoryObjectStore(), put: () => Promise.reject(new Error('the bucket is down')) }
    const sent = await createApp({ objectStore }).send()

    expect(sent.status).toBe(503)
    expect(sent.headers.get('retry-after')).toBe('5')
    expect(await countUploads()).toBe(0)
  })

  test("another player's upload, an unknown one and a made-up id are not found", async () => {
    const other = randomUUID()
    const digest = `sha256:${'a'.repeat(64)}`

    await database.sql`INSERT INTO accounts.users (id) VALUES (${other})`
    await database.sql`INSERT INTO replays.replay_files (digest, byte_size) VALUES (${digest}, 64)`

    const [upload] = await database.sql<Array<{ id: string }>>`
      INSERT INTO replays.uploads (account_id, digest, byte_size) VALUES (${other}, ${digest}, 64) RETURNING id
    `

    for (const uploadId of [upload?.id ?? '', randomUUID(), 'made-up']) {
      const answer = await createApp().read(uploadId)

      expect(answer.status).toBe(404)
      expect(await answer.json()).toEqual({ error: 'not_found' })
    }

    const signedOut = await createApp().read(upload?.id ?? '', { authorization: 'Bearer made-up' })

    expect(signedOut.status).toBe(401)
  })
})

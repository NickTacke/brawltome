import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'bun:test'
import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { createPostgresAccounts } from '@brawltome/accounts'
import type { ApiClientAdmission } from '@brawltome/api-keys'
import { createSiteKey, revokeSiteKey } from '@brawltome/api-keys'
import { replayDataSchema, replayTimelineSchema } from '@brawltome/contracts'
import type { TestDatabase } from '@brawltome/foundation/testing'
import { createTestDatabase, silentLogger } from '@brawltome/foundation/testing'
import type { JobFailureCode, ReplayJobs } from '@brawltome/replays'
import { createReplayJobs } from '@brawltome/replays'
import { createMemoryObjectStore, replaysTestModules } from '@brawltome/replays/testing'
import { createTelemetry } from '@brawltome/telemetry'
import { Hono } from 'hono'
import { createOrpcRoutes } from '../src/orpc/mount'
import { createOrpcRouter } from '../src/orpc/router'

const connectionString = process.env.DATABASE_URL
const report = { build: 'dev-1', patches: ['11.00'], artFormat: null }
const modules = replaysTestModules
const artBaseUrl = 'https://art.brawltome.app'

type Art = { state: string; manifestUrl: string | null; baseUrl: string | null }
type Parse = {
  id: string
  status: string
  patch: string | null
  build: string | null
  failure: string | null
  art: Art | null
}

type ErrorBody = { code: string; message: string; defined: boolean; data?: { retryAfterSeconds: number } }

describe.skipIf(!connectionString)('public replays over /v1', () => {
  let database: TestDatabase
  let app: Hono
  let jobs: ReplayJobs
  let admission: ApiClientAdmission
  let admitted: Array<{ clientId: string; requestLimitPerWindow: number }>
  const objectStore = createMemoryObjectStore()
  const artStore = createMemoryObjectStore()

  beforeAll(async () => {
    database = await createTestDatabase({ label: 'orpc_replay_api', modules })

    jobs = createReplayJobs({
      database,
      objectStore,
      artStore,
      accounts: createPostgresAccounts(database).accounts,
      logger: silentLogger,
      readPatchNotes: async () => [],
    })

    const runtime = {
      database,
      logger: silentLogger,
      replays: {
        files: objectStore,
        art: { store: artStore, hosts: { files: artBaseUrl, packs: 'https://api.brawltome.app/match-art' } },
        operatorAccountIds: [],
        isOpen: false,
      },
      apiKeys: {
        admitClient: async (client: { clientId: string; requestLimitPerWindow: number }) => {
          admitted.push(client)

          return admission
        },
        usageReaders: [],
      },
    }

    const router = createOrpcRouter(modules, runtime, {})

    app = new Hono()

    app.route(
      '/',
      createOrpcRoutes({
        telemetry: createTelemetry({ service: 'api', drainIntervalMs: 0 }),
        router,
        internalSecret: 'x',
      }),
    )
  }, 30_000)

  afterAll(async () => {
    await database?.drop()
  })

  beforeEach(async () => {
    admission = { outcome: 'admitted' }
    admitted = []

    // the files stay: their rows are what a later test reads back, and every test sends bytes of its own
    await database.sql`
      TRUNCATE replays.client_parses, replays.client_daily_files, replays.client_limits, api_keys.keys, api_keys.clients, replays.jobs, replays.extracts, replays.match_players,
        replays.matches CASCADE
    `
  })

  // a site as the key command leaves it
  async function clientWithKey(
    options: {
      dailyParseLimit?: number
      requestLimitPerWindow?: number
      status?: 'active' | 'revoked'
      isPublic?: boolean
    } = {},
  ) {
    const site = `site-${randomUUID()}`

    const { clientId, key } = await database.sql.begin((transaction) =>
      createSiteKey(transaction, { site, requestLimitPerWindow: options.requestLimitPerWindow ?? 100 }),
    )

    await database.sql`
      INSERT INTO replays.client_limits (client_id, daily_parse_limit, is_public)
      VALUES (${clientId}, ${options.dailyParseLimit ?? 500}, ${options.isPublic ?? false})
    `

    if (options.status === 'revoked') {
      await revokeSiteKey(database.sql, site)
    }

    return key
  }

  function replayBytes(): Uint8Array<ArrayBuffer> {
    const bytes = crypto.getRandomValues(new Uint8Array(40))

    bytes[0] = 0x78
    bytes[1] = 0xda

    return bytes
  }

  async function send(key: string | null, bytes: Uint8Array<ArrayBuffer> = replayBytes()): Promise<Response> {
    const form = new FormData()

    form.append('file', new File([bytes], 'a.replay'))

    const headers: Record<string, string> = key ? { authorization: `Bearer ${key}` } : {}

    return app.fetch(new Request('http://api.test/v1/replays', { method: 'POST', headers, body: form }))
  }

  async function read(key: string, path: string, acceptEncoding?: string): Promise<Response> {
    const headers: Record<string, string> = { authorization: `Bearer ${key}` }

    if (acceptEncoding !== undefined) {
      headers['accept-encoding'] = acceptEncoding
    }

    return app.fetch(new Request(`http://api.test/v1/replays/${path}`, { headers }))
  }

  // where the replays were first, and where sites and older versions of the npm client still call them
  const oldAddress = 'http://api.test/v1/replay-api/parses'

  async function sent(key: string, bytes?: Uint8Array<ArrayBuffer>): Promise<Parse> {
    const response = await send(key, bytes)

    expect(response.status).toBe(200)

    return (await response.json()) as Parse
  }

  async function finishNext(outcome: { line: string } | { failure: JobFailureCode }): Promise<void> {
    const claimed = await jobs.claim(report)
    const lease = { jobId: claimed?.jobId as string, leaseToken: claimed?.leaseToken as string }

    if ('line' in outcome) {
      await jobs.complete({ ...lease, line: outcome.line })

      return
    }

    await jobs.fail({ ...lease, code: outcome.failure, message: 'test' })
  }

  test('a request without a key or with an unknown key is unauthorized, and a revoked key says so', async () => {
    const revoked = await clientWithKey({ status: 'revoked' })

    const responses = [await send(null), await send('bt_unknownunknownunknownunknown00'), await send(revoked)]
    const codes = await Promise.all(responses.map(async (response) => ((await response.json()) as ErrorBody).code))

    expect(responses.map((response) => response.status)).toEqual([401, 401, 401])
    expect(codes).toEqual(['UNAUTHORIZED', 'UNAUTHORIZED', 'KEY_REVOKED'])
  })

  test('a missing key is asked for, and a key that was sent but is unknown is called unknown', async () => {
    const missing = (await (await send(null)).json()) as ErrorBody
    const wrong = (await (await send('bt_unknownunknownunknownunknown00')).json()) as ErrorBody

    expect(missing.message).toContain('Bearer')
    expect(wrong.message).toBe("This key isn't known; check that it was copied whole")
  })

  test('an id that is no UUID is refused with its own documented code, on every read', async () => {
    const key = await clientWithKey()

    const responses = [
      await read(key, 'abc'),
      await read(key, 'abc/data'),
      await read(key, 'abc/timeline'),
      await read(key, 'abc/art'),
    ]

    const bodies = await Promise.all(responses.map(async (response) => (await response.json()) as ErrorBody))

    expect(responses.map((response) => response.status)).toEqual([400, 400, 400, 400])

    expect(bodies.map((body) => [body.code, body.defined])).toEqual([
      ['INVALID_ID', true],
      ['INVALID_ID', true],
      ['INVALID_ID', true],
      ['INVALID_ID', true],
    ])
  })

  test('a bad id with a wrong key hears about the key first', async () => {
    const response = await read('bt_unknownunknownunknownunknown00', 'abc')

    expect(response.status).toBe(401)
    expect(((await response.json()) as ErrorBody).code).toBe('UNAUTHORIZED')
  })

  test('a sent ranked replay is parsed into a match, and its data comes gzipped', async () => {
    const key = await clientWithKey()
    const parse = await sent(key)

    expect(parse).toMatchObject({ status: 'queued', patch: null, build: null, failure: null, art: null })
    expect((await read(key, `${parse.id}/data`)).status).toBe(409)

    await finishNext({ line: realLine() })

    const done = (await (await read(key, parse.id)).json()) as Parse
    const response = await read(key, `${parse.id}/data`)
    const data = replayDataSchema.parse(JSON.parse(new TextDecoder().decode(Bun.gunzipSync(await response.bytes()))))

    const [match] = await database.sql<Array<{ isRanked: boolean }>>`
      SELECT is_ranked AS "isRanked" FROM replays.matches
    `

    expect(done).toMatchObject({ id: parse.id, status: 'done', patch: '11.00', build: 'dev-1', failure: null })
    expect(response.headers.get('content-encoding')).toBe('gzip')
    expect(response.headers.get('content-type')).toStartWith('application/json')
    expect(data).toMatchObject({ version: 1, build: 'dev-1', patch: '11.00' })
    expect(match?.isRanked).toBe(true)
  })

  test('every call still answers at the address it had before', async () => {
    const authorization = `Bearer ${await clientWithKey()}`
    const form = new FormData()

    form.append('file', new File([replayBytes()], 'a.replay'))

    const upload = await app.fetch(new Request(oldAddress, { method: 'POST', headers: { authorization }, body: form }))

    const { id } = (await upload.json()) as Parse

    await finishNext({ line: realLine() })

    const hidden = await app.fetch(
      new Request(`${oldAddress}/${id}`, {
        method: 'PATCH',
        headers: { authorization, 'content-type': 'application/json' },
        body: JSON.stringify({ visibility: 'private' }),
      }),
    )

    const reads = await Promise.all(
      ['', '/data', '/timeline', '/art'].map((path) =>
        app.fetch(new Request(`${oldAddress}/${id}${path}`, { headers: { authorization } })),
      ),
    )

    expect([upload, hidden, ...reads].map((response) => response.status)).toEqual([200, 200, 200, 200, 200, 200])
    expect(await hidden.json()).toEqual({ id, visibility: 'private' })
  })

  test('a sent custom room is kept private and becomes no match', async () => {
    const key = await clientWithKey()
    const parse = await sent(key)

    await finishNext({ line: customRoomLine() })

    const done = (await (await read(key, parse.id)).json()) as Parse
    const [matches] = await database.sql<Array<{ count: number }>>`SELECT count(*)::int AS count FROM replays.matches`

    expect(done).toMatchObject({ id: parse.id, status: 'done', patch: '11.00' })
    expect(matches?.count).toBe(0)
  })

  test('a file sent again is the same parse', async () => {
    const key = await clientWithKey()
    const bytes = replayBytes()
    const first = await sent(key, bytes)

    expect((await sent(key, bytes)).id).toBe(first.id)
  })

  test('another client can neither see a parse nor fetch its data', async () => {
    const parse = await sent(await clientWithKey())
    const other = await clientWithKey()

    expect((await read(other, parse.id)).status).toBe(404)
    expect((await read(other, `${parse.id}/data`)).status).toBe(404)
  })

  test('a file that is not a replay, or over 2 MiB, is refused', async () => {
    const key = await clientWithKey()
    const notReplay = await send(key, new Uint8Array([1, 2, 3]))
    const tooLarge = await send(key, new Uint8Array(3 * 1024 * 1024))

    expect([notReplay.status, tooLarge.status]).toEqual([422, 413])
    expect(((await notReplay.json()) as ErrorBody).code).toBe('NOT_A_REPLAY')
    expect(((await tooLarge.json()) as ErrorBody).code).toBe('FILE_TOO_LARGE')
  })

  test('admission gets the budget the key carries, not one shared by every key', async () => {
    const key = await clientWithKey({ requestLimitPerWindow: 400 })

    await send(key)

    expect(admitted.at(-1)).toMatchObject({ requestLimitPerWindow: 400 })
  })

  test('a client over its request budget is told when to try again, on reads as well as sends', async () => {
    const key = await clientWithKey()
    const parse = await sent(key)

    admission = { outcome: 'rate-limited', retryAfterSeconds: 42 }

    const responses = [await send(key), await read(key, parse.id), await read(key, `${parse.id}/data`)]
    const bodies = await Promise.all(responses.map((response) => response.json() as Promise<ErrorBody>))

    expect(responses.map((response) => response.status)).toEqual([429, 429, 429])

    for (const body of bodies) {
      expect(body).toMatchObject({ code: 'RATE_LIMITED', data: { retryAfterSeconds: 42 } })
    }
  })

  test('the data comes as plain json for a client that does not take gzip', async () => {
    const key = await clientWithKey()
    const parse = await sent(key)

    await finishNext({ line: realLine() })

    const plain = await read(key, `${parse.id}/data`, 'identity')
    const data = replayDataSchema.parse(JSON.parse(await plain.text()))

    expect(plain.headers.get('content-encoding')).toBeNull()
    expect(plain.headers.get('vary')).toBe('Accept-Encoding')
    expect(data).toMatchObject({ version: 1, build: 'dev-1' })

    const gzipped = await read(key, `${parse.id}/data`, 'gzip, deflate')

    expect(gzipped.headers.get('content-encoding')).toBe('gzip')
    expect(gzipped.headers.get('vary')).toBe('Accept-Encoding')
    expect(JSON.parse(new TextDecoder().decode(Bun.gunzipSync(await gzipped.bytes())))).toEqual(data)
  })

  test('the full timeline comes gzipped, or as plain json for a client that does not take gzip', async () => {
    const key = await clientWithKey()
    const parse = await sent(key)

    expect((await read(key, `${parse.id}/timeline`)).status).toBe(409)

    await finishNext({ line: realLine() })

    const gzipped = await read(key, `${parse.id}/timeline`)

    const timeline = replayTimelineSchema.parse(
      JSON.parse(new TextDecoder().decode(Bun.gunzipSync(await gzipped.bytes()))),
    )

    expect(gzipped.headers.get('content-encoding')).toBe('gzip')
    expect(gzipped.headers.get('vary')).toBe('Accept-Encoding')
    expect(gzipped.headers.get('content-type')).toStartWith('application/json')
    expect(timeline).toMatchObject({ version: 1, build: 'dev-1', patch: '11.00' })
    expect(timeline.objects.length).toBeGreaterThan(0)

    const plain = await read(key, `${parse.id}/timeline`, 'identity')

    expect(plain.headers.get('content-encoding')).toBeNull()
    expect(plain.headers.get('vary')).toBe('Accept-Encoding')
    expect(JSON.parse(await plain.text())).toEqual(timeline)
  })

  test('a custom room has no timeline, and another client can not fetch one', async () => {
    const key = await clientWithKey()
    const parse = await sent(key)

    await finishNext({ line: customRoomLine() })

    const response = await read(key, `${parse.id}/timeline`)

    expect(response.status).toBe(404)
    expect(((await response.json()) as ErrorBody).code).toBe('NO_TIMELINE')
    expect((await read(await clientWithKey(), `${parse.id}/timeline`)).status).toBe(404)
  })

  test('a ranked parse has null art until its art is read, which queues it once', async () => {
    const key = await clientWithKey()
    const parse = await sent(key)

    await finishNext({ line: realLine() })

    const queuedJobs = async () => {
      const [jobs] = await database.sql<Array<{ count: number }>>`
        SELECT count(*)::int AS count FROM replays.art_jobs WHERE kind = 'match' AND status = 'pending'
      `

      return jobs?.count
    }

    const unasked = (await (await read(key, parse.id)).json()) as Parse

    expect(unasked).toMatchObject({ status: 'done', art: null })
    expect(await queuedJobs()).toBe(0)

    const first = (await (await read(key, `${parse.id}/art`)).json()) as Art
    const second = (await (await read(key, `${parse.id}/art`)).json()) as Art
    const asked = (await (await read(key, parse.id)).json()) as Parse

    expect(first).toEqual({ state: 'queued', manifestUrl: null, baseUrl: artBaseUrl })
    expect(second).toEqual(first)
    expect(asked.art).toEqual(first)
    expect(await queuedJobs()).toBe(1)
  })

  test('a parse points at the manifest of its match once the art is drawn', async () => {
    const key = await clientWithKey()
    const parse = await sent(key)

    await finishNext({ line: realLine() })

    // the export itself is the replays module's; here the match only has to carry its result
    const manifestKey = 'matches/a/dev-1/manifest.json'

    await database.sql`
      UPDATE replays.matches SET art_state = 'ready', art_manifest_key = ${manifestKey}
    `

    const ready = { state: 'ready', manifestUrl: `${artBaseUrl}/${manifestKey}`, baseUrl: artBaseUrl }

    expect(await (await read(key, `${parse.id}/art`)).json()).toEqual(ready)
    expect(((await (await read(key, parse.id)).json()) as Parse).art).toEqual(ready)
  })

  test('a parse that stayed private has no art and no addresses', async () => {
    const key = await clientWithKey()
    const parse = await sent(key)

    await finishNext({ line: customRoomLine() })

    const none = { state: 'none', manifestUrl: null, baseUrl: null }

    expect(await (await read(key, `${parse.id}/art`)).json()).toEqual(none)
    expect(((await (await read(key, parse.id)).json()) as Parse).art).toEqual(none)
  })

  test('the art of a parse that is not done yet is refused, and another client gets no art at all', async () => {
    const key = await clientWithKey()
    const parse = await sent(key)
    const queued = await read(key, `${parse.id}/art`)

    expect(queued.status).toBe(409)
    expect(((await queued.json()) as ErrorBody).code).toBe('NOT_DONE')
    expect((await read(await clientWithKey(), `${parse.id}/art`)).status).toBe(404)
  })

  test('a parse that is done still has no art for another client', async () => {
    const key = await clientWithKey()
    const parse = await sent(key)

    await finishNext({ line: realLine() })

    const other = await read(await clientWithKey(), `${parse.id}/art`)

    expect((await read(key, `${parse.id}/art`)).status).toBe(200)
    expect(other.status).toBe(404)
    expect(((await other.json()) as ErrorBody).code).toBe('NOT_FOUND')
  })

  test('the daily limit counts files sent today, and sending one of them again is free', async () => {
    const key = await clientWithKey({ dailyParseLimit: 2 })
    const first = replayBytes()

    await sent(key, first)
    await sent(key, replayBytes())

    const refused = await send(key)
    const body = (await refused.json()) as ErrorBody

    expect(refused.status).toBe(429)
    expect(body.code).toBe('DAILY_LIMIT')
    expect(body.data?.retryAfterSeconds).toBeLessThanOrEqual(24 * 60 * 60)
    expect((await send(key, first)).status).toBe(200)
  })

  test('two files at once against a daily limit of one: one is taken', async () => {
    const key = await clientWithKey({ dailyParseLimit: 1 })
    const responses = await Promise.all([send(key), send(key)])

    expect(responses.map((response) => response.status).sort((left, right) => left - right)).toEqual([200, 429])

    // a file refused after it reached the bucket still has the row the cleanup finds it by
    const digests = objectStore
      .keys()
      .filter((objectKey) => /^replays\/[0-9a-f]{64}\.replay$/.test(objectKey))
      .map((objectKey) => `sha256:${objectKey.slice('replays/'.length, -'.replay'.length)}`)

    const [tracked] = await database.sql<Array<{ count: number }>>`
      SELECT count(*)::int AS count FROM replays.replay_files WHERE digest = ANY(${digests}::text[])
    `

    expect(tracked?.count).toBe(digests.length)
  })

  // what other public keys used up today
  async function usePublicTotals() {
    const other = await clientWithKey({ isPublic: true })

    await database.sql`
      INSERT INTO replays.client_parses (client_id, digest)
      SELECT client_id, 'sha256:' || number FROM api_keys.keys, generate_series(1, 8000) AS number
      WHERE key_prefix = ${other.slice(0, 8)}
    `

    await database.sql`
      INSERT INTO replays.art_jobs (kind, patch, status, is_public)
      SELECT 'warm', '11.00', 'completed', true FROM generate_series(1, 5000)
    `
  }

  test('public keys share a daily total of files, and invited keys do not', async () => {
    const publicKey = await clientWithKey({ isPublic: true })
    const invitedKey = await clientWithKey()
    const first = replayBytes()

    await sent(publicKey, first)
    await usePublicTotals()

    const refused = await send(publicKey)
    const body = (await refused.json()) as ErrorBody

    expect(refused.status).toBe(429)
    expect(body.code).toBe('DAILY_LIMIT')
    expect(body.message).toContain('No more uploads today')
    expect(body.data?.retryAfterSeconds).toBeGreaterThan(0)
    expect((await send(publicKey, first)).status).toBe(200)
    expect((await send(invitedKey)).status).toBe(200)
  })

  test('a public key gets one try a day for a file that fails, an invited key as many as it sends', async () => {
    const bytes = replayBytes()
    const publicKey = await clientWithKey({ isPublic: true })
    const invitedKey = await clientWithKey()

    await sent(publicKey, bytes)
    await finishNext({ failure: 'game-error' })

    expect((await sent(publicKey, bytes)).status).toBe('failed')
    expect((await sent(invitedKey, bytes)).status).toBe('queued')

    await finishNext({ failure: 'game-error' })
    await database.sql`UPDATE replays.client_parses SET requested_at = requested_at - interval '1 day'`

    expect((await sent(publicKey, bytes)).status).toBe('queued')
  })

  test('public keys share a daily total of drawn matches, and still read art asked for before', async () => {
    const publicKey = await clientWithKey({ isPublic: true })
    const invitedKey = await clientWithKey()
    const bytes = replayBytes()
    const parse = await sent(publicKey, bytes)
    const invitedParse = await sent(invitedKey, bytes)

    await finishNext({ line: realLine() })
    await usePublicTotals()

    const artOf = async (key: string, id: string) => (await (await read(key, `${id}/art`)).json()) as Art

    expect(await artOf(publicKey, parse.id)).toEqual({ state: 'failed', manifestUrl: null, baseUrl: null })
    expect(await artOf(invitedKey, invitedParse.id)).toMatchObject({ state: 'queued' })
    expect(await artOf(publicKey, parse.id)).toMatchObject({ state: 'queued' })
  })

  test('a client with 50 files waiting is told to wait', async () => {
    const key = await clientWithKey()

    for (let index = 0; index < 50; index += 1) {
      await sent(key)
    }

    const refused = await send(key)

    expect(refused.status).toBe(429)
    expect(((await refused.json()) as ErrorBody).code).toBe('TOO_MANY_PENDING')

    await finishNext({ failure: 'game-error' })

    expect((await send(key)).status).toBe(200)
  })

  test('a file parsed already is taken again with 50 files waiting', async () => {
    const key = await clientWithKey()
    const parsed = replayBytes()
    const first = await sent(key, parsed)

    await finishNext({ line: realLine() })

    for (let index = 0; index < 50; index += 1) {
      await sent(key)
    }

    expect(((await (await send(key)).json()) as ErrorBody).code).toBe('TOO_MANY_PENDING')
    expect(await sent(key, parsed)).toMatchObject({ id: first.id, status: 'done' })
  })

  test('a failed parse names an unsupported patch, and any other failure as a failed parse', async () => {
    const key = await clientWithKey()
    const unsupported = await sent(key)
    const broken = await sent(key)

    await finishNext({ failure: 'patch-not-supported' })
    await finishNext({ failure: 'never-ended' })

    expect(await (await read(key, unsupported.id)).json()).toMatchObject({
      status: 'failed',
      failure: 'patch-not-supported',
    })

    expect(await (await read(key, broken.id)).json()).toMatchObject({ status: 'failed', failure: 'parse-failed' })
  })

  test('a parse whose data was kept past its 7 days reads as expired', async () => {
    const key = await clientWithKey()
    const parse = await sent(key)

    await finishNext({ line: customRoomLine() })
    await database.sql`UPDATE replays.extracts SET requested_at = clock_timestamp() - interval '8 days'`
    await database.sql`UPDATE replays.maintenance SET last_run_at = 'epoch'`
    // a claim runs the daily cleanup
    await jobs.claim(report)

    expect(await (await read(key, parse.id)).json()).toMatchObject({ status: 'expired' })
    expect((await read(key, `${parse.id}/data`)).status).toBe(409)
  })

  // a ranked parse whose match nobody opened for long enough to give up its data
  async function expiredParse(key: string): Promise<Parse> {
    const parse = await sent(key)

    await finishNext({ line: realLine() })
    await database.sql`UPDATE replays.matches SET kept_until = clock_timestamp()`
    await database.sql`UPDATE replays.maintenance SET last_run_at = 'epoch' WHERE name = 'match-expiry'`
    await jobs.claim(report)

    // the claim doesn't wait for the cleanup
    while (await hasLine()) {
      await Bun.sleep(5)
    }

    return parse
  }

  async function hasLine(): Promise<boolean> {
    const lines = await database.sql`SELECT 1 FROM replays.matches WHERE timeline_key IS NOT NULL`

    return lines.length > 0
  }

  test('a ranked parse nobody read for a while is parsed again when it is read', async () => {
    const key = await clientWithKey()
    const parse = await expiredParse(key)

    expect((await read(key, `${parse.id}/data`)).status).toBe(409)
    expect(await (await read(key, parse.id)).json()).toMatchObject({ status: 'queued' })

    await finishNext({ line: realLine() })

    expect(await (await read(key, parse.id)).json()).toMatchObject({ status: 'done', art: null })
    expect((await read(key, `${parse.id}/data`)).status).toBe(200)
  })

  test('five reads at once of a parse that gave up its data all say it is queued', async () => {
    const key = await clientWithKey()
    const parse = await expiredParse(key)
    const answers = await Promise.all(Array.from({ length: 5 }, () => read(key, parse.id)))
    const parses = await Promise.all(answers.map((answer) => answer.json() as Promise<Parse>))

    expect(parses.map(({ status }) => status)).toEqual(Array.from({ length: 5 }, () => 'queued'))
  })

  test.each([true, false])('reading it again counts as a file sent today, public key: %p', async (isPublic) => {
    const key = await clientWithKey({ isPublic, dailyParseLimit: 1 })
    const parse = await expiredParse(key)

    await database.sql`UPDATE replays.client_parses SET requested_at = requested_at - interval '8 days'`

    const other = await sent(key)

    expect(await (await read(key, parse.id)).json()).toMatchObject({ status: 'expired' })

    await database.sql`UPDATE replays.client_parses SET requested_at = requested_at - interval '1 day' WHERE id = ${other.id}`

    expect(await (await read(key, parse.id)).json()).toMatchObject({ status: 'queued' })
    expect((await send(key)).status).toBe(429)
  })

  test('the OpenAPI document lists the paths behind the bearer key, with the data and timeline as JSON', async () => {
    type Operation = {
      security?: unknown
      responses: Record<string, { content?: Record<string, { schema: { properties?: object } }> }>
    }

    const response = await app.fetch(new Request('http://api.test/openapi.json'))

    const document = (await response.json()) as {
      paths: Record<string, Record<string, Operation>>
      components: { securitySchemes: Record<string, unknown> }
    }

    const operations = [
      document.paths['/replays']?.post,
      document.paths['/replays/{id}']?.get,
      document.paths['/replays/{id}/data']?.get,
      document.paths['/replays/{id}/timeline']?.get,
      document.paths['/replays/{id}/art']?.get,
    ]

    const dataSchema = operations[2]?.responses['200']?.content?.['application/json']?.schema
    const timelineSchema = operations[3]?.responses['200']?.content?.['application/json']?.schema
    const keyOnEach = Array.from({ length: operations.length }, () => [{ apiKey: [] }])

    expect(document.components.securitySchemes.apiKey).toEqual({ type: 'http', scheme: 'bearer' })
    expect(operations.map((operation) => operation?.security)).toEqual(keyOnEach)
    expect(Object.keys(dataSchema?.properties ?? {})).toEqual(expect.arrayContaining(['version', 'match', 'timeline']))

    expect(Object.keys(timelineSchema?.properties ?? {})).toEqual(
      expect.arrayContaining(['version', 'state', 'objects']),
    )
  })
})

// a real anonymised ranked 1v1, shared with the match-insights module's tests
function realLine(): string {
  const path = resolve(import.meta.dir, '../../../packages/modules/match-insights/tests/fixtures/duel-a.line.gz')

  return new TextDecoder().decode(Bun.gunzipSync(readFileSync(path)))
}

// the same duel as a custom room, which the game marks custom and records no timeline for
function customRoomLine(): string {
  const line = JSON.parse(realLine()) as { match: { rules: Record<string, unknown> }; timeline?: unknown }

  line.match.rules = { ...line.match.rules, queue: 'custom', isRanked: false, isCustom: true }
  delete line.timeline

  return JSON.stringify(line)
}

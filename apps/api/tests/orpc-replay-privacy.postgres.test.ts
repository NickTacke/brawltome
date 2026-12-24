import { afterAll, beforeAll, beforeEach, describe, expect, spyOn, test } from 'bun:test'
import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { createPostgresAccounts } from '@brawltome/accounts'
import { accountsTestModules } from '@brawltome/accounts/testing'
import { apiKeysModule, createSiteKey } from '@brawltome/api-keys'
import type { ReplayVisibility } from '@brawltome/contracts'
import type { TestDatabase } from '@brawltome/foundation/testing'
import { createTestDatabase, silentLogger } from '@brawltome/foundation/testing'
import { replayApiModule } from '@brawltome/replay-api'
import type { ReplayJobs } from '@brawltome/replays'
import { createReplayJobs, REPLAY_TIMELINE_TRIM, replaysModule } from '@brawltome/replays'
import { createMemoryObjectStore } from '@brawltome/replays/testing'
import { createTelemetry } from '@brawltome/telemetry'
import { Hono } from 'hono'
import { createOrpcRoutes } from '../src/orpc/mount'
import { createOrpcRouter } from '../src/orpc/router'

const connectionString = process.env.DATABASE_URL
const secret = 'orpc-replay-privacy-test-secret'
const report = { build: 'dev-1', patches: ['11.00'], artFormat: null }
const modules = [...accountsTestModules, apiKeysModule, replaysModule, replayApiModule]
const line = realLine()

type Parse = { id: string; status: string; visibility: string }

describe.skipIf(!connectionString)('private replays over /v1', () => {
  let database: TestDatabase
  let app: Hono
  let jobs: ReplayJobs
  let sessionToken: string
  const objectStore = createMemoryObjectStore()
  const artStore = createMemoryObjectStore()

  beforeAll(async () => {
    database = await createTestDatabase({ label: 'orpc_replay_privacy', modules })

    const { accounts } = createPostgresAccounts(database)

    const signIn = await accounts.signInWithDiscord({
      providerAccountId: 'orpc-replay-privacy',
      displayName: 'Ada',
      avatarHash: null,
    })

    sessionToken = signIn.sessionToken

    jobs = createReplayJobs({
      database,
      objectStore,
      artStore,
      accounts,
      logger: silentLogger,
      readPatchNotes: async () => [],
    })

    // an operator's upload owns any match, so the test needs no Steam check
    const runtime = {
      database,
      logger: silentLogger,
      replays: {
        files: objectStore,
        art: {
          store: artStore,
          hosts: { files: 'https://art.brawltome.app', packs: 'https://api.brawltome.app/match-art' },
        },
        operatorAccountIds: [signIn.account.id],
        isOpen: true,
      },
      apiKeys: { admitClient: async () => ({ outcome: 'admitted' }) as const, usageReaders: [] },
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

  beforeEach(async () => {
    await database.sql`
      TRUNCATE replay_api.parses, replay_api.daily_files, replay_api.client_limits, api_keys.keys, api_keys.clients, replays.art_jobs, replays.jobs, replays.extracts,
        replays.match_uploads, replays.uploads, replays.match_players, replays.matches
    `
  })

  async function clientKey(): Promise<string> {
    const { clientId, key } = await database.sql.begin((transaction) =>
      createSiteKey(transaction, { site: `site-${randomUUID()}`, requestLimitPerWindow: 100 }),
    )

    await database.sql`
      INSERT INTO replay_api.client_limits (client_id, daily_parse_limit, is_public) VALUES (${clientId}, 500, false)
    `

    return key
  }

  function replayBytes(): Uint8Array<ArrayBuffer> {
    const bytes = crypto.getRandomValues(new Uint8Array(40))

    bytes[0] = 0x78
    bytes[1] = 0xda

    return bytes
  }

  function sendForm(key: string, bytes: Uint8Array<ArrayBuffer>, visibility?: string): Promise<Response> {
    const form = new FormData()

    form.append('file', new File([bytes], 'a.replay'))

    if (visibility !== undefined) {
      form.append('visibility', visibility)
    }

    return partner(key, '', { method: 'POST', body: form })
  }

  async function send(key: string, bytes: Uint8Array<ArrayBuffer>, visibility?: ReplayVisibility): Promise<Parse> {
    const response = await sendForm(key, bytes, visibility)

    expect(response.status).toBe(200)

    return (await response.json()) as Parse
  }

  function setVisibility(key: string, id: string, visibility: unknown): Promise<Response> {
    return partner(key, `/${id}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ visibility }),
    })
  }

  async function partner(key: string, path: string, init: RequestInit = {}): Promise<Response> {
    const headers = new Headers(init.headers)

    headers.set('authorization', `Bearer ${key}`)

    return app.fetch(new Request(`http://api.test/v1/replay-api/parses${path}`, { ...init, headers }))
  }

  async function uploadOnSite(bytes: Uint8Array<ArrayBuffer>): Promise<void> {
    const form = new FormData()

    form.append('files[0]', new File([bytes], 'a.replay'))

    const response = await site('/me/replays', { method: 'POST', body: form })

    expect(response.status).toBe(200)
  }

  async function site(path: string, init: RequestInit = {}): Promise<Response> {
    const headers = { 'x-internal-secret': secret, 'x-visitor-session': sessionToken }

    return app.fetch(new Request(`http://api.test/v1${path}`, { ...init, headers }))
  }

  async function parseNext(build = report.build): Promise<void> {
    const claimed = await jobs.claim({ ...report, build })

    expect(claimed).not.toBeNull()

    const outcome = await jobs.complete({
      jobId: claimed?.jobId as string,
      leaseToken: claimed?.leaseToken as string,
      line,
    })

    expect(outcome).toBe('completed')
  }

  async function storedMatch(): Promise<{ id: string; build: string; playerId: number }> {
    const [match] = await database.sql<Array<{ id: string; build: string; playerId: string }>>`
      SELECT match.id, match.build, player.brawlhalla_id AS "playerId" FROM replays.matches AS match
      JOIN replays.match_players AS player ON player.match_id = match.id LIMIT 1
    `

    if (!match) {
      throw new Error('no match is stored')
    }

    return { ...match, playerId: Number(match.playerId) }
  }

  // which of BrawlTome's own pages have the only match stored
  async function whereShown(): Promise<Record<string, boolean>> {
    const { id, build, playerId } = await storedMatch()

    const isListed = async (path: string) => {
      const page = (await (await site(path)).json()) as { matches: Array<{ id: string }> }

      return page.matches.some((match) => match.id === id)
    }

    const isServed = async (path: string) => {
      const { status } = await site(path)

      expect([200, 404]).toContain(status)

      return status === 200
    }

    return {
      recent: await isListed('/matches'),
      player: await isListed(`/players/${playerId}/matches`),
      page: await isServed(`/matches/${id}`),
      file: await isServed(`/matches/${id}/replay`),
      playback: await isServed(`/matches/${id}/playback/${build}/1`),
      timeline: await isServed(`/matches/${id}/timeline/${build}/${REPLAY_TIMELINE_TRIM}`),
    }
  }

  const everywhere = { recent: true, player: true, page: true, file: true, playback: true, timeline: true }
  const nowhere = { recent: false, player: false, page: false, file: false, playback: false, timeline: false }

  test('a private ranked replay is on none of our pages, and its sender reads all of it', async () => {
    const key = await clientKey()
    const parse = await send(key, replayBytes(), 'private')

    await parseNext()

    const read = (await (await partner(key, `/${parse.id}`)).json()) as Parse
    const art = await partner(key, `/${parse.id}/art`)

    expect(await whereShown()).toEqual(nowhere)
    expect(read).toMatchObject({ status: 'done', visibility: 'private' })
    expect((await partner(key, `/${parse.id}/data`)).status).toBe(200)
    expect((await partner(key, `/${parse.id}/timeline`)).status).toBe(200)
    expect(await art.json()).toMatchObject({ state: 'queued' })
  })

  test('a replay sent without a visibility is public', async () => {
    const parse = await send(await clientKey(), replayBytes())

    await parseNext()

    expect(parse.visibility).toBe('public')
    expect(await whereShown()).toEqual(everywhere)
  })

  test('an unknown visibility is refused, and nothing is sent', async () => {
    const response = await sendForm(await clientKey(), replayBytes(), 'hidden')
    const parses = await database.sql`SELECT 1 FROM replay_api.parses`

    expect(response.status).toBe(400)
    expect(await response.json()).toMatchObject({ code: 'INVALID_VISIBILITY', defined: true })
    expect(parses).toHaveLength(0)
  })

  test('an upload whose key is revoked while it is stored leaves no parse behind', async () => {
    const key = await clientKey()
    const store = objectStore.put

    const put = spyOn(objectStore, 'put').mockImplementationOnce(async (...file) => {
      await store(...file)
      await database.sql`UPDATE api_keys.keys SET revoked_at = now()`
    })

    const response = await sendForm(key, replayBytes())
    const parses = await database.sql`SELECT 1 FROM replay_api.parses`

    put.mockRestore()

    expect(response.status).toBe(401)
    expect(await response.json()).toMatchObject({ code: 'KEY_REVOKED', defined: true })
    expect(parses).toHaveLength(0)
  })

  test('its sender hides a public replay and shows it again', async () => {
    const key = await clientKey()
    const { id } = await send(key, replayBytes())

    await parseNext()

    const hidden = await setVisibility(key, id, 'private')

    expect(await hidden.json()).toEqual({ id, visibility: 'private' })
    expect(await whereShown()).toEqual(nowhere)
    expect((await setVisibility(key, id, 'public')).status).toBe(200)
    expect(await whereShown()).toEqual(everywhere)
  })

  test('one hidden while it still waits on its parse is never shown', async () => {
    const key = await clientKey()
    const { id } = await send(key, replayBytes())

    await setVisibility(key, id, 'private')
    await parseNext()

    expect(await whereShown()).toEqual(nowhere)
  })

  test('sending a private file again without a visibility keeps it private', async () => {
    const key = await clientKey()
    const bytes = replayBytes()

    await send(key, bytes, 'private')
    await parseNext()

    expect((await send(key, bytes)).visibility).toBe('private')
    expect(await whereShown()).toEqual(nowhere)

    await send(key, bytes, 'public')

    expect(await whereShown()).toEqual(everywhere)
  })

  test('only the sender changes a visibility, to one there is', async () => {
    const key = await clientKey()
    const { id } = await send(key, replayBytes())

    const refused = [
      await setVisibility(await clientKey(), id, 'private'),
      await setVisibility(key, 'abc', 'private'),
      await setVisibility(key, id, 'hidden'),
      await setVisibility(key, id, undefined),
    ]

    const codes = await Promise.all(refused.map(async (response) => ((await response.json()) as { code: string }).code))

    expect(refused.map((response) => response.status)).toEqual([404, 400, 400, 400])
    expect(codes).toEqual(['NOT_FOUND', 'INVALID_ID', 'INVALID_VISIBILITY', 'INVALID_VISIBILITY'])

    await parseNext()
    expect(await whereShown()).toEqual(everywhere)
  })

  test.each([
    ['public', 'private'],
    ['private', 'public'],
  ] as const)('a file two sites sent, first %s and then %s, is shown until both hide it', async (first, second) => {
    const bytes = replayBytes()
    const [firstKey, secondKey] = [await clientKey(), await clientKey()]
    const firstParse = await send(firstKey, bytes, first)
    const secondParse = await send(secondKey, bytes, second)

    await parseNext()
    expect(await whereShown()).toEqual(everywhere)

    await setVisibility(firstKey, firstParse.id, 'private')
    await setVisibility(secondKey, secondParse.id, 'private')
    expect(await whereShown()).toEqual(nowhere)
  })

  test('two sites deciding about one file at once leave it as their parses say', async () => {
    const bytes = replayBytes()
    const [firstKey, secondKey] = [await clientKey(), await clientKey()]
    const firstParse = await send(firstKey, bytes, 'private')
    const secondParse = await send(secondKey, bytes, 'private')

    await parseNext()

    for (let round = 0; round < 10; round += 1) {
      await Promise.all([
        setVisibility(firstKey, firstParse.id, round % 2 === 0 ? 'public' : 'private'),
        setVisibility(secondKey, secondParse.id, 'private'),
      ])

      expect((await whereShown()).page).toBe(round % 2 === 0)
    }
  })

  test.each(['before', 'after'])('a player uploading it on BrawlTome %s its parse shows it', async (when) => {
    const key = await clientKey()
    const bytes = replayBytes()
    const { id } = await send(key, bytes, 'private')

    if (when === 'before') {
      await uploadOnSite(bytes)
      await parseNext()
    } else {
      await parseNext()
      expect(await whereShown()).toEqual(nowhere)
      await uploadOnSite(bytes)
    }

    expect(await whereShown()).toEqual(everywhere)

    await setVisibility(key, id, 'private')

    expect(await whereShown()).toEqual(everywhere)
  })

  test('a match an upload brought in stays when a site sends the same file as private', async () => {
    const bytes = replayBytes()

    await uploadOnSite(bytes)
    await parseNext()
    await send(await clientKey(), bytes, 'private')

    expect(await whereShown()).toEqual(everywhere)
  })

  test('a visitor asking for a hidden match neither keeps its data nor has it parsed again', async () => {
    const key = await clientKey()
    const parse = await send(key, replayBytes(), 'private')

    await parseNext()

    const { id } = await storedMatch()

    const keptUntil = async () => {
      const [match] = await database.sql<Array<{ keptUntil: Date }>>`
        SELECT kept_until AS "keptUntil" FROM replays.matches WHERE id = ${id}
      `

      return match?.keptUntil
    }

    const before = await keptUntil()

    await whereShown()
    expect(await keptUntil()).toEqual(before)

    await giveUpData()
    await whereShown()
    await setVisibility(key, parse.id, 'private')
    expect(await jobs.claim(report)).toBeNull()
  })

  // as the cleanup leaves a match nobody opened
  async function giveUpData(): Promise<void> {
    await database.sql`UPDATE replays.matches SET timeline_key = NULL`
  }

  test('one its sender has parsed again after its data went stays private', async () => {
    const key = await clientKey()
    const { id } = await send(key, replayBytes(), 'private')

    await parseNext()
    await giveUpData()

    const read = (await (await partner(key, `/${id}`)).json()) as Parse

    expect(read).toMatchObject({ status: 'queued', visibility: 'private' })

    await parseNext()
    expect(await whereShown()).toEqual(nowhere)
  })

  test('a new build parsing it again leaves it private', async () => {
    const bytes = replayBytes()

    await send(await clientKey(), bytes, 'private')
    await parseNext()

    await database.sql`INSERT INTO replays.jobs (digest, kind) SELECT digest, 'reparse' FROM replays.matches`
    await parseNext('dev-2')

    expect((await storedMatch()).build).toBe('dev-2')
    expect(await whereShown()).toEqual(nowhere)
  })
})

// a real anonymised ranked 1v1, shared with the match-insights module's tests
function realLine(): string {
  const path = resolve(import.meta.dir, '../../../packages/modules/match-insights/tests/fixtures/duel-a.line.gz')

  return new TextDecoder().decode(Bun.gunzipSync(readFileSync(path)))
}

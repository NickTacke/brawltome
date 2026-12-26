import { afterAll, beforeAll, beforeEach, describe, expect, spyOn, test } from 'bun:test'
import { randomUUID } from 'node:crypto'
import { createPostgresAccounts } from '@brawltome/accounts'
import { createSiteKey } from '@brawltome/api-keys'
import type { ReplayVisibility } from '@brawltome/contracts'
import type { TestDatabase } from '@brawltome/foundation/testing'
import { createTestDatabase, silentLogger } from '@brawltome/foundation/testing'
import type { ReplayJobs } from '@brawltome/replays'
import { createReplayJobs, REPLAY_TIMELINE_TRIM } from '@brawltome/replays'
import { createMemoryObjectStore, replaysTestModules } from '@brawltome/replays/testing'
import type { Hono } from 'hono'
import { createOrpcRouter } from '../src/orpc/router'
import { customRoomLine, realLine, replayBytes } from './fixtures/replay-files'
import { createRouterApp } from './fixtures/router-app'

const connectionString = process.env.DATABASE_URL
const secret = 'orpc-replay-privacy-test-secret'
const report = { build: 'dev-1', patches: ['11.00'], artFormat: null }
const modules = replaysTestModules
const rankedLine = realLine()
const customLine = customRoomLine()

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

    app = createRouterApp({ router: createOrpcRouter(modules, runtime, {}), internalSecret: secret })
  }, 30_000)

  afterAll(async () => {
    await database?.drop()
  })

  beforeEach(async () => {
    await database.sql`
      TRUNCATE replays.client_parses, replays.client_daily_files, replays.client_limits, api_keys.keys, api_keys.clients, replays.art_jobs, replays.jobs, replays.extracts,
        replays.match_uploads, replays.uploads, replays.match_players, replays.matches
    `
  })

  async function clientKey(): Promise<string> {
    const { clientId, key } = await database.sql.begin((transaction) =>
      createSiteKey(transaction, { site: `site-${randomUUID()}`, requestLimitPerWindow: 100 }),
    )

    await database.sql`
      INSERT INTO replays.client_limits (client_id, daily_parse_limit, is_public) VALUES (${clientId}, 500, false)
    `

    return key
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

    return app.fetch(new Request(`http://api.test/v1/replays${path}`, { ...init, headers }))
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

  async function parseNext({ build = report.build, line = rankedLine } = {}): Promise<void> {
    const claimed = await jobs.claim({ ...report, build })

    expect(claimed).not.toBeNull()

    const outcome = await jobs.complete({
      jobId: claimed?.jobId as string,
      leaseToken: claimed?.leaseToken as string,
      line,
    })

    expect(outcome).toBe('completed')
  }

  async function storedMatch(): Promise<{ id: string; build: string; playerId: number; playerName: string }> {
    const [match] = await database.sql<Array<{ id: string; build: string; playerId: string; playerName: string }>>`
      SELECT match.id, match.build, player.brawlhalla_id AS "playerId", player.name AS "playerName" FROM replays.matches AS match
      JOIN replays.match_players AS player ON player.match_id = match.id LIMIT 1
    `

    if (!match) {
      throw new Error('no match is stored')
    }

    return { ...match, playerId: Number(match.playerId) }
  }

  // which of BrawlTome's own pages have the only match stored
  async function whereShown(): Promise<Record<string, boolean>> {
    const { id, build, playerId, playerName } = await storedMatch()

    const isListed = async (path: string) => {
      const page = (await (await site(path)).json()) as { matches: Array<{ id: string }> }

      return page.matches.some((match) => match.id === id)
    }

    const { skins } = (await (await site(`/last-skins?ids=${playerId}`)).json()) as { skins: unknown[] }

    const isServed = async (path: string) => {
      const { status } = await site(path)

      expect([200, 404]).toContain(status)

      return status === 200
    }

    return {
      recent: await isListed('/matches'),
      player: await isListed(`/players/${playerId}/matches`),
      found: await isListed(`/matches?q=${playerName}`),
      skin: skins.length > 0,
      page: await isServed(`/matches/${id}`),
      file: await isServed(`/matches/${id}/replay`),
      playback: await isServed(`/matches/${id}/playback/${build}/1`),
      timeline: await isServed(`/matches/${id}/timeline/${build}/${REPLAY_TIMELINE_TRIM}`),
    }
  }

  const everywhere = {
    recent: true,
    player: true,
    found: true,
    skin: true,
    page: true,
    file: true,
    playback: true,
    timeline: true,
  }

  const nowhere = {
    recent: false,
    player: false,
    found: false,
    skin: false,
    page: false,
    file: false,
    playback: false,
    timeline: false,
  }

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
    const parses = await database.sql`SELECT 1 FROM replays.client_parses`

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
    const parses = await database.sql`SELECT 1 FROM replays.client_parses`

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
    await parseNext({ build: 'dev-2' })

    expect((await storedMatch()).build).toBe('dev-2')
    expect(await whereShown()).toEqual(nowhere)
  })

  test('a custom room sent as public is on none of our pages, and its sender reads all of it', async () => {
    const key = await clientKey()
    const parse = await send(key, replayBytes(), 'public')

    await parseNext({ line: customLine })

    const read = (await (await partner(key, `/${parse.id}`)).json()) as Parse
    const art = await partner(key, `/${parse.id}/art`)

    expect(await whereShown()).toEqual(nowhere)
    expect(read).toMatchObject({ status: 'done', visibility: 'public' })
    expect((await partner(key, `/${parse.id}/data`)).status).toBe(200)
    expect((await partner(key, `/${parse.id}/timeline`)).status).toBe(200)
    expect(await art.json()).toMatchObject({ state: 'queued' })
  })

  test('no site can show a custom room, however often it is made public or sent', async () => {
    const [firstKey, secondKey] = [await clientKey(), await clientKey()]
    const bytes = replayBytes()
    const { id } = await send(firstKey, bytes, 'private')

    await parseNext({ line: customLine })
    expect((await setVisibility(firstKey, id, 'public')).status).toBe(200)
    expect(await whereShown()).toEqual(nowhere)

    const second = await send(secondKey, bytes, 'public')

    expect(await whereShown()).toEqual(nowhere)
    expect(await (await partner(secondKey, `/${second.id}/art`)).json()).toMatchObject({ state: 'queued' })
  })

  test('a custom room stays hidden once it is parsed again', async () => {
    const key = await clientKey()
    const { id } = await send(key, replayBytes())

    await parseNext({ line: customLine })
    await giveUpData()
    expect(await (await partner(key, `/${id}`)).json()).toMatchObject({ status: 'queued' })
    await parseNext({ build: 'dev-2', line: customLine })

    expect((await storedMatch()).build).toBe('dev-2')
    expect(await whereShown()).toEqual(nowhere)
  })

  test.each(['before', 'after'])(
    'a player uploading a custom room on BrawlTome %s its parse shows it',
    async (when) => {
      const bytes = replayBytes()

      await send(await clientKey(), bytes)

      if (when === 'before') {
        await uploadOnSite(bytes)
        await parseNext({ line: customLine })
      } else {
        await parseNext({ line: customLine })
        expect(await whereShown()).toEqual(nowhere)
        await uploadOnSite(bytes)
      }

      expect(await whereShown()).toEqual(everywhere)
    },
  )
})

import type { Mock } from 'bun:test'
import { describe, expect, mock, test } from 'bun:test'
import type { ReplayUploadResultContract } from '@brawltome/contracts'
import { loadMatchesPage } from '../src/server/load-matches-page'
import {
  loadMatch,
  serveMatchTimeline,
  servePlaybackTimeline,
  serveReplayFile,
  uploadForVisitor,
} from '../src/server/replay-data'
import { siteTelemetry } from '../src/server/telemetry'
import { apiUrl, useApiSettings } from './api-stub'

type Call = { path: string; method: string; headers: Headers; body: BodyInit | null | undefined }

function stubApi(answer: (path: string) => Response): Call[] {
  const calls: Call[] = []

  globalThis.fetch = mock(async (input: string | URL | Request, init: RequestInit = {}) => {
    const path = String(input).replace(`${apiUrl}/v1`, '')

    calls.push({ path, method: init.method ?? 'GET', headers: new Headers(init.headers), body: init.body })

    return answer(path)
  }) as unknown as typeof fetch

  return calls
}

const emptyRecord = { games: 0, wins: 0, draws: 0, lastParsedAt: null, legends: [] }
const replay = () => new File([Uint8Array.of(0x78, 0xda, 1)], '[11.00] BigCrystalTemple.replay')
const signedIn = { session: { token: 'raw-session-token', drop: () => undefined }, isSameOrigin: true }

const outcome: ReplayUploadResultContract['outcomes'][number] = {
  uploadId: null,
  fileName: 'x.replay',
  status: 'queued',
  matchId: null,
  rejection: null,
}

const matchDetail = {
  id: '6f9a7f4e-3c1d-4b2a-9e8f-1a2b3c4d5e6f',
  patch: '11.00',
  mapName: 'Big Crystal Temple',
  modeName: 'Stock',
  isRanked: true,
  isCustom: false,
  durationMs: 180000,
  parsedAt: '2026-11-13T20:00:00.000Z',
  mapPictureUrl: null,
  queue: 'ranked',
  hasTeams: false,
  hasTeamDamage: false,
  stocks: 3,
  isReliable: true,
  failedChecks: [],
  players: [],
  replay: { available: true, patch: '11.00', fileName: '[11.00] BigCrystalTemple.replay' },
  insights: null,
  art: { state: 'none' as const, manifestUrl: null, baseUrl: null },
  playbackPath: null,
  timelinePath: null,
}

describe('uploading replays for a visitor', () => {
  useApiSettings()

  test('forwards the files as multipart with the session and the internal secret', async () => {
    const calls = stubApi(() => Response.json({ outcomes: [outcome] }))

    const answer = await uploadForVisitor({ files: [replay()] }, signedIn)

    expect(answer).toEqual({ kind: 'uploaded', outcomes: [outcome] })
    expect(calls[0]?.path).toBe('/me/replays')
    expect(calls[0]?.method).toBe('POST')
    expect(calls[0]?.headers.get('x-visitor-session')).toBe('raw-session-token')
    expect(calls[0]?.headers.get('x-internal-secret')).toBe('test-internal-secret')
    expect((calls[0]?.body as FormData | undefined)?.get('files[0]')).toBeInstanceOf(File)
  })

  test('sends when each file was last changed along, in the order of the files', async () => {
    const calls = stubApi(() => Response.json({ outcomes: [outcome, outcome] }))
    const batch = { files: [replay(), replay()], lastModifiedMs: [1_795_032_000_000, 1_795_035_600_000] }

    await uploadForVisitor(batch, signedIn)

    const form = calls[0]?.body as FormData | undefined

    expect(form?.get('files[1]')).toBeInstanceOf(File)
    expect(form?.get('lastModifiedMs[0]')).toBe('1795032000000')
    expect(form?.get('lastModifiedMs[1]')).toBe('1795035600000')
  })

  test('a batch without those times is sent as before', async () => {
    const calls = stubApi(() => Response.json({ outcomes: [outcome] }))

    await uploadForVisitor({ files: [replay()] }, signedIn)

    expect([...((calls[0]?.body as FormData | undefined)?.keys() ?? [])]).toEqual(['files[0]'])
  })

  test('refuses a request from another site without calling the api', async () => {
    const calls = stubApi(() => Response.json({ outcomes: [] }))

    expect(await uploadForVisitor({ files: [replay()] }, { ...signedIn, isSameOrigin: false })).toEqual({
      kind: 'failed',
    })

    expect(calls).toEqual([])
  })

  test('a signed-out visitor is told to sign in', async () => {
    stubApi(() => Response.json({ outcomes: [] }))

    expect(
      await uploadForVisitor(
        { files: [replay()] },
        { ...signedIn, session: { token: undefined, drop: () => undefined } },
      ),
    ).toEqual({
      kind: 'signedOut',
    })
  })

  test('an account without a verified player is told to link Steam', async () => {
    stubApi(() => new Response(JSON.stringify({ code: 'FORBIDDEN' }), { status: 403 }))

    expect(await uploadForVisitor({ files: [replay()] }, signedIn)).toEqual({ kind: 'notVerified' })
  })
})

describe('reading matches', () => {
  useApiSettings()

  test('an unknown match is null', async () => {
    stubApi(() => new Response(JSON.stringify({ code: 'NOT_FOUND' }), { status: 404 }))

    expect(await loadMatch(matchDetail.id)).toBeNull()
  })

  test('a malformed id is null without an api call', async () => {
    const calls = stubApi(() => Response.json(matchDetail))

    expect(await loadMatch('not-an-id')).toBeNull()
    expect(calls).toEqual([])
  })

  test('any other failure is logged, and thrown without its detail', async () => {
    stubApi(() => new Response('secret detail', { status: 503 }))

    const failure = await loadMatch(matchDetail.id).catch((error: unknown) => error)
    const logError = siteTelemetry.logger.error as Mock<typeof siteTelemetry.logger.error>

    expect(failure).toEqual(new Error(`load match ${matchDetail.id}: the match could not be read`))
    expect(logError.mock.calls.map(([event]) => event)).toEqual(['site.match.load_failed'])
  })

  test('a match is read and checked', async () => {
    stubApi(() => Response.json(matchDetail))

    const calls = stubApi(() => Response.json(matchDetail))

    expect(await loadMatch(matchDetail.id, 'raw-session-token')).toEqual(matchDetail)
    expect(calls[0]?.headers.get('x-visitor-session')).toBe('raw-session-token')
  })

  test('the replay file is passed through with its name, and 410 once it is gone', async () => {
    stubApi((path) =>
      path.endsWith('/replay')
        ? new Response(Uint8Array.of(0x78, 0xda), {
            headers: { 'content-disposition': 'attachment; filename="[11.00] BigCrystalTemple.replay"' },
          })
        : Response.json({}),
    )

    const file = await serveReplayFile(matchDetail.id)

    expect(file.status).toBe(200)
    expect(file.headers.get('content-disposition')).toContain('[11.00] BigCrystalTemple.replay')
    expect(new Uint8Array(await file.arrayBuffer())).toEqual(Uint8Array.of(0x78, 0xda))

    stubApi(() => new Response(JSON.stringify({ code: 'GONE' }), { status: 410 }))

    expect((await serveReplayFile(matchDetail.id)).status).toBe(410)
  })
})

describe('serving a match timeline for the replay viewer', () => {
  useApiSettings()

  const gzipped = Bun.gzipSync(JSON.stringify({ version: 5 }))

  test('asks the api for the full timeline and passes it through like the playback one', async () => {
    const calls = stubApi(
      () => new Response(gzipped, { headers: { 'content-type': 'application/gzip', 'x-replays-open': 'true' } }),
    )

    const answer = await serveMatchTimeline(matchDetail.id, 'dev 1', '5', 'raw-session-token')

    expect(calls[0]?.path).toBe(`/matches/${matchDetail.id}/timeline/dev%201/5`)
    expect(calls[0]?.headers.get('x-visitor-session')).toBe('raw-session-token')
    expect(answer.headers.get('content-encoding')).toBe('gzip')
    expect(answer.headers.get('cache-control')).toBe('private, max-age=31536000, immutable')
    expect(new Uint8Array(await answer.arrayBuffer())).toEqual(gzipped)
  })

  test('passes the api 404 through as 404', async () => {
    stubApi(() => new Response(JSON.stringify({ code: 'NOT_FOUND' }), { status: 404 }))

    expect((await serveMatchTimeline(matchDetail.id, 'dev-1', '5')).status).toBe(404)
  })

  test('keeps it private while replays are closed', async () => {
    stubApi(() => new Response(gzipped, { headers: { 'x-replays-open': 'false' } }))

    expect((await serveMatchTimeline(matchDetail.id, 'dev-1', '5')).headers.get('cache-control')).toBe(
      'private, no-store',
    )
  })

  test('answers 502 for any other api failure and logs it as a match timeline failure', async () => {
    stubApi(() => new Response('secret detail', { status: 500 }))

    const answer = await serveMatchTimeline(matchDetail.id, 'dev-1', '5')
    const logError = siteTelemetry.logger.error as Mock<typeof siteTelemetry.logger.error>
    const events = logError.mock.calls.map(([event]) => event)

    expect(answer.status).toBe(502)
    expect(events).toContain('site.replays.match_timeline_failed')
  })
})

describe('serving a match playback timeline', () => {
  useApiSettings()

  const gzipped = Bun.gzipSync(JSON.stringify({ stepMs: 16 }))

  const timeline = (isOpen: boolean) =>
    new Response(gzipped, { headers: { 'content-type': 'application/gzip', 'x-replays-open': String(isOpen) } })

  test('passes the gzip bytes through as json, keeping them private while replays are closed', async () => {
    const calls = stubApi(() => timeline(false))

    const answer = await servePlaybackTimeline(matchDetail.id, 'dev-1', '1', 'raw-session-token')

    expect(calls[0]?.path).toBe(`/matches/${matchDetail.id}/playback/dev-1/1`)
    expect(calls[0]?.headers.get('x-visitor-session')).toBe('raw-session-token')
    expect(answer.status).toBe(200)
    expect(answer.headers.get('content-type')).toBe('application/json')
    expect(answer.headers.get('content-encoding')).toBe('gzip')
    expect(answer.headers.get('x-content-type-options')).toBe('nosniff')
    expect(answer.headers.get('cache-control')).toBe('private, no-store')
    expect(new Uint8Array(await answer.arrayBuffer())).toEqual(gzipped)
  })

  test('lets everything cache it for good once replays are open', async () => {
    stubApi(() => timeline(true))

    const answer = await servePlaybackTimeline(matchDetail.id, 'dev-1', '1')

    expect(answer.headers.get('cache-control')).toBe('private, max-age=31536000, immutable')
  })

  test('spells a build with odd characters safely in the api address', async () => {
    const calls = stubApi(() => timeline(false))

    await servePlaybackTimeline(matchDetail.id, 'dev 1/../x', '1')

    expect(calls[0]?.path).toBe(`/matches/${matchDetail.id}/playback/dev%201%2F..%2Fx/1`)
  })

  test('passes the api 404 through as 404', async () => {
    stubApi(() => new Response(JSON.stringify({ code: 'NOT_FOUND' }), { status: 404 }))

    const answer = await servePlaybackTimeline(matchDetail.id, 'dev-1', '1')

    expect(answer.status).toBe(404)
    expect(answer.headers.get('content-encoding')).toBeNull()
  })

  test('answers 502 without details for any other api failure', async () => {
    stubApi(() => new Response('secret detail', { status: 500 }))

    const answer = await servePlaybackTimeline(matchDetail.id, 'dev-1', '1')

    expect(answer.status).toBe(502)
    expect(await answer.text()).not.toContain('secret')
  })
})

describe('the matches page while replays are closed', () => {
  useApiSettings()

  test('a visitor who may not see replays gets the coming-soon page', async () => {
    process.env.PUBLIC_API_URL = 'https://api.test'

    stubApi((path) =>
      path === '/me/replays/access'
        ? Response.json({ isOpen: false, canSee: false, canUpload: false })
        : Response.json({}),
    )

    expect(await loadMatchesPage('raw-session-token')).toEqual({ kind: 'comingSoon' })
  })

  test('signed out while closed is the coming-soon page too, without asking about an account', async () => {
    process.env.PUBLIC_API_URL = 'https://api.test'
    const calls = stubApi(() => Response.json({ isOpen: false, canSee: false, canUpload: false }))

    expect(await loadMatchesPage(undefined)).toEqual({ kind: 'comingSoon' })
    expect(calls.map((call) => call.path)).toEqual(['/me/replays/access'])
  })
})

describe('the matches page for a signed-in visitor', () => {
  useApiSettings()

  const account = {
    id: '2f1b5ca7-0c73-4ac8-93ea-a22a663cb295',
    displayName: 'Ada',
    avatarUrl: null,
    createdAt: '2025-03-12T10:00:00.000Z',
  }

  const answers: Record<string, unknown> = {
    '/me/replays/access': { isOpen: false, canSee: true, canUpload: true },
    '/account': { status: 'signedIn', account, sessionExpiresAt: '2026-11-20T12:00:00.000Z' },
    '/me/replays': { replays: [] },
    '/me/matches?limit=50': { player: null, record: emptyRecord, matches: [], nextCursor: null },
    '/me/matches?limit=50&queue=2v2': { player: null, record: emptyRecord, matches: [], nextCursor: null },
    '/matches?limit=50': { matches: [], nextCursor: null },
    '/matches?limit=50&queue=2v2': { matches: [], nextCursor: null },
  }

  test('is there for anyone signed in, without a Steam link', async () => {
    process.env.PUBLIC_API_URL = 'https://api.test'
    stubApi((path) => Response.json(answers[path] ?? {}))

    expect(await loadMatchesPage('raw-session-token')).toMatchObject({ kind: 'signedIn', mine: { player: null } })
  })

  test('asks nothing more for one without older replays, or when an older api doesn’t say', async () => {
    process.env.PUBLIC_API_URL = 'https://api.test'
    const calls = stubApi((path) => Response.json(answers[path] ?? {}))

    expect(await loadMatchesPage('raw-session-token')).toMatchObject({ older: null })

    expect(calls.map((call) => call.path)).toEqual([
      '/me/replays/access',
      '/account',
      '/me/replays',
      '/me/matches?limit=50',
      '/matches?limit=50',
    ])
  })

  test('brings their older replays of the queue they picked', async () => {
    process.env.PUBLIC_API_URL = 'https://api.test'

    const withOlder: Record<string, unknown> = {
      ...answers,
      '/me/replays': { replays: [], hasOlderMatches: true },
      '/me/replays/older?limit=50&queue=2v2': { matches: [], nextCursor: 'next-page' },
    }

    const calls = stubApi((path) => Response.json(withOlder[path] ?? {}))
    const page = await loadMatchesPage('raw-session-token', { queue: '2v2' })

    expect(page).toMatchObject({ older: { matches: [], nextCursor: 'next-page' } })
    expect(calls.at(-1)?.headers.get('x-visitor-session')).toBe('raw-session-token')
  })
})

describe('a search of the matches page', () => {
  useApiSettings()

  test('narrows every list, with the queue, and takes over what the api counted', async () => {
    process.env.PUBLIC_API_URL = 'https://api.test'

    const query = 'limit=50&queue=1v1&q=kelpo+100%25'
    const found = { games: 70, wins: 40, draws: 1 }
    const none = { matches: [], nextCursor: null }

    const answers: Record<string, unknown> = {
      '/me/replays/access': { isOpen: true, canSee: true, canUpload: true },
      '/account': {
        status: 'signedIn',
        account: {
          id: '2f1b5ca7-0c73-4ac8-93ea-a22a663cb295',
          displayName: 'Ada',
          avatarUrl: null,
          createdAt: '2025-03-12T10:00:00.000Z',
        },
        sessionExpiresAt: '2026-11-20T12:00:00.000Z',
      },
      '/me/replays': { replays: [], hasOlderMatches: true },
      [`/me/matches?${query}`]: { player: null, record: emptyRecord, found, ...none },
      [`/matches?${query}`]: none,
      [`/me/replays/older?${query}`]: none,
    }

    stubApi((path) => Response.json(answers[path] ?? {}))

    const page = await loadMatchesPage('raw-session-token', { queue: '1v1', q: 'kelpo 100%' })

    expect(page).toMatchObject({ mine: { found }, recent: none, older: none })
  })
})

describe('the matches page for a signed-out visitor', () => {
  useApiSettings()

  test('lists everyone’s latest matches without asking for the visitor’s own', async () => {
    process.env.PUBLIC_API_URL = 'https://api.test'

    const answers: Record<string, unknown> = {
      '/me/replays/access': { isOpen: true, canSee: true, canUpload: false },
      '/matches?limit=50': { matches: [], nextCursor: 'next-page' },
    }

    const calls = stubApi((path) => Response.json(answers[path] ?? {}))

    expect(await loadMatchesPage(undefined)).toMatchObject({
      kind: 'signedOut',
      signInUrl: 'https://api.test/auth/discord/login?from=matches',
      recent: { nextCursor: 'next-page' },
    })

    expect(calls.map((call) => call.path)).toEqual(['/me/replays/access', '/matches?limit=50'])
  })

  test('asks for one queue when the visitor picked one', async () => {
    process.env.PUBLIC_API_URL = 'https://api.test'

    const answers: Record<string, unknown> = {
      '/me/replays/access': { isOpen: true, canSee: true, canUpload: false },
      '/matches?limit=50&queue=2v2': { matches: [], nextCursor: null },
    }

    stubApi((path) => Response.json(answers[path] ?? {}))

    expect(await loadMatchesPage(undefined, { queue: '2v2' })).toMatchObject({ kind: 'signedOut' })
  })
})

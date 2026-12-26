import { afterEach, describe, expect, jest, test } from 'bun:test'
import { createClient } from '../src'
import { artBaseUrl, artBody, createFetchMock, jsonResponse, parseBody, parseId } from './fetch-mock'

const key = 'bt_0123456789abcdefghijklmnopqrstuv'
const manifestUrl = `${artBaseUrl}/matches/m/dev-1/manifest.json`
const match = { mapName: 'Shadowscar Landing', isCustom: false, players: [] }
const customMatch = { ...match, isCustom: true }
const timeline = { version: 1, stepMs: 16, startStep: 0, endStep: 100 }

const dataBody = (body = match, trimmed: object | null = { stepMs: 16 }) =>
  jsonResponse({ version: 1, match: body, timeline: trimmed })

const noTimeline = jsonResponse(
  { defined: true, code: 'NO_TIMELINE', status: 404, message: 'This replay has no timeline' },
  404,
)

// lets the client's awaited reads settle before the clock moves on
async function settle(): Promise<void> {
  for (let turn = 0; turn < 20; turn += 1) {
    await Promise.resolve()
  }
}

function clientFor(responses: Response[]) {
  const mock = createFetchMock(responses)

  return { client: createClient({ key, fetch: mock.fetch }), requests: mock.requests }
}

afterEach(() => {
  jest.useRealTimers()
})

describe('getReplay', () => {
  test('is parsing while the parse is queued, with one request', async () => {
    const { client, requests } = clientFor([jsonResponse(parseBody('queued'))])

    expect<unknown>(await client.getReplay(parseId)).toEqual({ state: 'parsing', id: parseId })
    expect(requests).toHaveLength(1)
  })

  test('is drawing with the match while the art is queued, and reads the match once', async () => {
    const { client, requests } = clientFor([
      jsonResponse(parseBody('done', artBody('queued'))),
      dataBody(),
      jsonResponse(parseBody('done', artBody('queued'))),
    ])

    expect<unknown>(await client.getReplay(parseId)).toEqual({ state: 'drawing', id: parseId, match })
    expect<unknown>(await client.getReplay(parseId)).toEqual({ state: 'drawing', id: parseId, match })

    expect(requests.map((request) => new URL(request.url).pathname)).toEqual([
      `/v1/replays/${parseId}`,
      `/v1/replays/${parseId}/data`,
      `/v1/replays/${parseId}`,
    ])
  })

  test('is ready with the match, the timeline and where the art is', async () => {
    const { client } = clientFor([
      jsonResponse(parseBody('done', artBody('ready', manifestUrl))),
      dataBody(),
      jsonResponse(timeline),
    ])

    expect<unknown>(await client.getReplay(parseId)).toEqual({
      state: 'ready',
      id: parseId,
      match,
      timeline,
      art: { manifestUrl, baseUrl: artBaseUrl },
    })
  })

  test('plays with the art of the export before while a new one is drawn or failed', async () => {
    for (const state of ['queued', 'failed']) {
      const { client } = clientFor([
        jsonResponse(parseBody('done', artBody(state, manifestUrl))),
        dataBody(),
        jsonResponse(timeline),
      ])

      expect((await client.getReplay(parseId)).state).toBe('ready')
    }
  })

  test('names why a replay cannot be played back', async () => {
    const cases: Array<[Response[], string]> = [
      [[jsonResponse({ ...parseBody('failed'), failure: 'patch-not-supported' })], 'patch-not-supported'],
      [[jsonResponse(parseBody('failed'))], 'parse-failed'],
      [[jsonResponse(parseBody('expired'))], 'expired'],
      [[jsonResponse(parseBody('done', artBody('failed'))), dataBody()], 'art-failed'],
      [[jsonResponse(parseBody('done', artBody('none'))), dataBody()], 'no-art'],
      [[jsonResponse(parseBody('done', artBody('none'))), dataBody(customMatch)], 'no-art'],
      [[jsonResponse(parseBody('done', artBody('none'))), dataBody(customMatch, null)], 'no-timeline'],
      [[jsonResponse(parseBody('done', artBody('ready', manifestUrl))), dataBody(), noTimeline], 'no-timeline'],
    ]

    for (const [responses, reason] of cases) {
      const replay = await clientFor(responses).client.getReplay(parseId)

      expect(replay).toMatchObject({ state: 'failed', reason })
    }
  })

  test('asks the art endpoint when the parse carries no art', async () => {
    const { client, requests } = clientFor([
      jsonResponse(parseBody('done')),
      dataBody(),
      jsonResponse(artBody('queued')),
    ])

    expect((await client.getReplay(parseId)).state).toBe('drawing')
    expect(new URL(requests[2]?.url ?? '').pathname).toBe(`/v1/replays/${parseId}/art`)
  })

  test('two asks at once share one read', async () => {
    const { client, requests } = clientFor([jsonResponse(parseBody('queued'))])

    const [first, second] = await Promise.all([client.getReplay(parseId), client.getReplay(parseId)])

    expect(first).toEqual(second)
    expect(requests).toHaveLength(1)
  })

  test('a failed read is not kept, so the next ask reads again', async () => {
    const { client, requests } = clientFor([jsonResponse({}, 500), jsonResponse(parseBody('queued'))])

    await expect(client.getReplay(parseId)).rejects.toThrow()
    expect((await client.getReplay(parseId)).state).toBe('parsing')
    expect(requests).toHaveLength(2)
  })
})

describe('waitForReplay', () => {
  test('stops waiting on a read that hangs once the signal aborts', async () => {
    const mock = createFetchMock([() => new Response(new ReadableStream())])
    const client = createClient({ key, fetch: mock.fetch })
    const controller = new AbortController()
    const waiting = client.waitForReplay(parseId, { signal: controller.signal })

    await settle()
    controller.abort(new Error('left the page'))

    await expect(waiting).rejects.toThrow('left the page')
  })

  test('polls until the replay is ready', async () => {
    jest.useFakeTimers()

    const { client, requests } = clientFor([
      jsonResponse(parseBody('queued')),
      jsonResponse(parseBody('done', artBody('ready', manifestUrl))),
      dataBody(),
      jsonResponse(timeline),
    ])

    const waiting = client.waitForReplay(parseId, { intervalMs: 1000 })

    await settle()
    expect(requests).toHaveLength(1)

    jest.advanceTimersByTime(1000)

    expect((await waiting).state).toBe('ready')
    expect(requests).toHaveLength(4)
  })

  test('stops at a failure', async () => {
    const { client } = clientFor([jsonResponse(parseBody('expired'))])

    expect(await client.waitForReplay(parseId)).toMatchObject({ state: 'failed', reason: 'expired' })
  })
})

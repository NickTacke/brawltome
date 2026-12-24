import { describe, expect, test } from 'bun:test'
import type { BrawltomeClient } from '../src'
import { BrawltomeApiError, createClient } from '../src'
import { createFetchMock, jsonResponse } from './fetch-mock'

const key = 'bt_0123456789abcdefghijklmnopqrstuv'
const baseUrl = 'https://api.brawltome.app/v1'
const spriteId = 58996266

// the one request a call sends, and what the call resolves to
async function sent(call: (client: BrawltomeClient) => Promise<unknown>, body: unknown = {}) {
  const mock = createFetchMock([jsonResponse(body)])
  const answer = await call(createClient({ key, fetch: mock.fetch }))
  const [request] = mock.requests

  if (!request) {
    throw new Error('the call sent no request')
  }

  return { answer, url: request.url, method: request.init.method, headers: new Headers(request.init.headers) }
}

describe('player calls', () => {
  test.each<[string, (client: BrawltomeClient) => Promise<unknown>, string]>([
    ['getPlayer', (client) => client.getPlayer(spriteId), '/players/58996266'],
    ['getPlayers', (client) => client.getPlayers([spriteId, 2752696]), '/players?ids=58996266%2C2752696'],
    ['findPlayers', (client) => client.findPlayers('spung'), '/players/search?query=spung'],
    ['getHistory', (client) => client.getHistory(spriteId), '/players/58996266/history'],
    ['getLadder', (client) => client.getLadder('1v1'), '/ladders/1v1'],
    ['getLadder of a region', (client) => client.getLadder('2v2', { region: 'US-E' }), '/ladders/2v2?region=US-E'],
  ])('%s reads its address with the key and returns the answer', async (_, call, path) => {
    const body = { season: 43 }
    const { answer, url, method, headers } = await sent(call, body)

    expect(url).toBe(`${baseUrl}${path}`)
    expect(method ?? 'GET').toBe('GET')
    expect(headers.get('authorization')).toBe(`Bearer ${key}`)
    expect(headers.get('accept')).toBe('application/json')
    expect(answer).toEqual(body)
  })

  test('a name arrives as it was typed, with spaces, unicode and signs', async () => {
    const name = 'Glue (The Return) & 斬撃+é?'
    const { url } = await sent((client) => client.findPlayers(name))

    expect(new URL(url).searchParams.get('query')).toBe(name)
    expect([...new URL(url).searchParams.keys()]).toEqual(['query'])
  })
})

describe('getHistory', () => {
  async function sentQuery(options: Parameters<BrawltomeClient['getHistory']>[1]) {
    const { url } = await sent((client) => client.getHistory(spriteId, options))

    return Object.fromEntries(new URL(url).searchParams)
  }

  test('sends every option it is given', async () => {
    expect(await sentQuery({ season: 42, since: '2026-12-23T20:15:00Z', mode: 'solo2v2' })).toEqual({
      season: '42',
      since: '2026-12-23T20:15:00Z',
      mode: 'solo2v2',
    })
  })

  test('sends no option that is left out or undefined', async () => {
    expect(await sentQuery({})).toEqual({})
    expect(await sentQuery({ season: undefined, since: undefined, mode: '2v2' })).toEqual({ mode: '2v2' })
  })

  test('takes since as a Date, or as a string with an offset', async () => {
    expect(await sentQuery({ since: new Date('2026-12-23T20:15:00Z') })).toEqual({ since: '2026-12-23T20:15:00.000Z' })
    expect(await sentQuery({ since: '2026-12-23T21:15:00+01:00' })).toEqual({ since: '2026-12-23T21:15:00+01:00' })
  })

  test('rejects a Date that is no time, without a request', async () => {
    const mock = createFetchMock([])
    const history = createClient({ key, fetch: mock.fetch }).getHistory(spriteId, { since: new Date('soon') })

    await expect(history).rejects.toThrow(RangeError)
    expect(mock.requests).toEqual([])
  })
})

describe('player errors', () => {
  test.each([
    { code: 'PLAYER_NOT_FOUND', status: 404, message: 'We never saw a player with this id' },
    { code: 'INVALID_REQUEST', status: 400, message: 'id has to be a Brawlhalla id, like 58996266' },
  ] as const)('$code is a BrawltomeApiError with its code', async ({ code, status, message }) => {
    const mock = createFetchMock([jsonResponse({ defined: true, code, status, message }, status)])
    const client = createClient({ key, fetch: mock.fetch })
    const error = await client.getPlayer(1).catch((error_: unknown) => error_)

    if (!(error instanceof BrawltomeApiError)) {
      throw new Error('expected a BrawltomeApiError')
    }

    expect(error.code).toBe(code)
    expect(error.status).toBe(status)
    expect(error.message).toBe(message)
  })
})

import { describe, expect, test } from 'bun:test'
import type { ReplayArt, UploadOptions } from '../src'
import { BrawltomeApiError, createClient } from '../src'
import { createFetchMock, jsonResponse, parseBody, parseId } from './fetch-mock'

const key = 'bt_0123456789abcdefghijklmnopqrstuv'

describe('createClient', () => {
  test('refuses to start without a key', () => {
    expect(() => createClient({ key: '' })).toThrow(TypeError)
  })

  test('sends the key as a bearer token to the public base URL', async () => {
    const mock = createFetchMock([jsonResponse(parseBody('queued'))])
    const client = createClient({ key, fetch: mock.fetch })

    const parse = await client.getParse(parseId)
    const headers = new Headers(mock.requests[0]?.init.headers)

    expect(parse.status).toBe('queued')
    expect(mock.requests[0]?.url).toBe(`https://api.brawltome.app/v1/replay-api/parses/${parseId}`)
    expect(headers.get('authorization')).toBe(`Bearer ${key}`)
    expect(headers.get('accept')).toBe('application/json')
  })

  test('reads the key on each request, so a getter can hand in a new one', async () => {
    const mock = createFetchMock([jsonResponse(parseBody('done')), jsonResponse(parseBody('done'))])
    const keys = ['bt_first', 'bt_second']
    let current = 0

    const client = createClient({
      get key() {
        return keys[current] ?? ''
      },
      fetch: mock.fetch,
    })

    await client.getParse(parseId)
    current = 1
    await client.getParse(parseId)

    const sent = mock.requests.map(({ init }) => new Headers(init.headers).get('authorization'))

    expect(sent).toEqual(['Bearer bt_first', 'Bearer bt_second'])
  })

  test('takes a base URL with or without a trailing slash, and escapes the id', async () => {
    const mock = createFetchMock([jsonResponse(parseBody('done'))])
    const client = createClient({ key, baseUrl: 'http://localhost:3001/v1/', fetch: mock.fetch })

    await client.getParse('a/b')

    expect(mock.requests[0]?.url).toBe('http://localhost:3001/v1/replay-api/parses/a%2Fb')
  })

  test('fetches the data and the timeline', async () => {
    const mock = createFetchMock([jsonResponse({ version: 1 }), jsonResponse({ version: 1, stepMs: 16 })])
    const client = createClient({ key, fetch: mock.fetch })

    const data = await client.getData(parseId)
    const timeline = await client.getTimeline(parseId)

    expect(data).toMatchObject({ version: 1 })
    expect(timeline).toMatchObject({ stepMs: 16 })

    expect(mock.requests.map((request) => new URL(request.url).pathname)).toEqual([
      `/v1/replay-api/parses/${parseId}/data`,
      `/v1/replay-api/parses/${parseId}/timeline`,
    ])
  })

  test('fetches where the match art is served', async () => {
    const art: ReplayArt = {
      state: 'ready',
      manifestUrl: 'https://art.test/matches/a/manifest.json',
      baseUrl: 'https://art.test',
    }

    const mock = createFetchMock([jsonResponse(art)])
    const client = createClient({ key, fetch: mock.fetch })

    expect(await client.getArt(parseId)).toEqual(art)
    expect(new URL(mock.requests[0]?.url).pathname).toBe(`/v1/replay-api/parses/${parseId}/art`)
  })
})

describe('uploadReplay', () => {
  const bytes = new Uint8Array([1, 2, 3, 4])

  async function uploadedFile(file: Blob | Uint8Array | ArrayBuffer, fileName?: string): Promise<File> {
    const mock = createFetchMock([jsonResponse(parseBody('queued'))])
    const client = createClient({ key, fetch: mock.fetch })

    await client.uploadReplay(file, fileName)

    const request = mock.requests[0]

    expect(request?.init.method).toBe('POST')
    expect(request?.url).toBe('https://api.brawltome.app/v1/replay-api/parses')

    const form = request?.init.body

    if (!(form instanceof FormData)) {
      throw new Error('upload body is not a form')
    }

    const sent = form.get('file')

    if (!(sent instanceof File)) {
      throw new Error('form has no file field')
    }

    return sent
  }

  test('sends bytes as the form field file', async () => {
    const sent = await uploadedFile(bytes, 'ranked.replay')

    expect(sent.name).toBe('ranked.replay')
    expect(new Uint8Array(await sent.arrayBuffer())).toEqual(bytes)
  })

  test('takes an ArrayBuffer or a Blob, and names the file when no name is given', async () => {
    const fromBuffer = await uploadedFile(bytes.buffer)
    const fromBlob = await uploadedFile(new Blob([bytes]))

    expect(fromBuffer.name).toBe('match.replay')
    expect(fromBlob.size).toBe(4)
  })

  test('sends only the bytes of a view, not its whole buffer', async () => {
    const view = new Uint8Array([9, 9, 1, 2, 9]).subarray(2, 4)
    const sent = await uploadedFile(view)

    expect(new Uint8Array(await sent.arrayBuffer())).toEqual(new Uint8Array([1, 2]))
  })
})

describe('visibility', () => {
  async function sentForm(options?: UploadOptions | string): Promise<FormData> {
    const mock = createFetchMock([jsonResponse(parseBody('queued'))])

    await createClient({ key, fetch: mock.fetch }).uploadReplay(new Uint8Array([1]), options)

    const form = mock.requests[0]?.init.body

    if (!(form instanceof FormData)) {
      throw new Error('upload body is not a form')
    }

    return form
  }

  test('an upload names its visibility only when it is given one', async () => {
    const asPrivate = await sentForm({ visibility: 'private', fileName: 'ranked.replay' })

    expect(asPrivate.get('visibility')).toBe('private')
    expect(asPrivate.get('file')).toHaveProperty('name', 'ranked.replay')
    expect((await sentForm()).has('visibility')).toBe(false)
    expect((await sentForm('ranked.replay')).has('visibility')).toBe(false)
  })

  test('is set on the parse as JSON', async () => {
    const mock = createFetchMock([jsonResponse({ id: parseId, visibility: 'private' })])

    await createClient({ key, fetch: mock.fetch }).setVisibility(parseId, 'private')

    const request = mock.requests[0]
    const headers = new Headers(request?.init.headers)

    expect(request?.url).toBe(`https://api.brawltome.app/v1/replay-api/parses/${parseId}`)
    expect(request?.init.method).toBe('PATCH')
    expect(request?.init.body).toBe('{"visibility":"private"}')
    expect(headers.get('content-type')).toBe('application/json')
    expect(headers.get('authorization')).toBe(`Bearer ${key}`)
  })
})

describe('errors', () => {
  async function caught(response: Response): Promise<BrawltomeApiError> {
    const mock = createFetchMock([response])
    const client = createClient({ key, fetch: mock.fetch })
    const error = await client.uploadReplay(new Uint8Array([1])).catch((error_: unknown) => error_)

    if (!(error instanceof BrawltomeApiError)) {
      throw new Error('expected a BrawltomeApiError')
    }

    return error
  }

  test('carry the code, status, message and retryAfterSeconds', async () => {
    const error = await caught(
      jsonResponse(
        {
          defined: true,
          code: 'DAILY_LIMIT',
          status: 429,
          message: 'Your daily limit is used up',
          data: { retryAfterSeconds: 3600 },
        },
        429,
      ),
    )

    expect(error.name).toBe('BrawltomeApiError')
    expect(error.code).toBe('DAILY_LIMIT')
    expect(error.status).toBe(429)
    expect(error.message).toBe('Your daily limit is used up')
    expect(error.retryAfterSeconds).toBe(3600)
  })

  test('without retry data, have no retryAfterSeconds', async () => {
    const error = await caught(
      jsonResponse({ defined: true, code: 'NOT_A_REPLAY', status: 422, message: 'Not a replay' }, 422),
    )

    expect(error.code).toBe('NOT_A_REPLAY')
    expect(error.retryAfterSeconds).toBeUndefined()
  })

  test('an undocumented code or a page that is not JSON is UNEXPECTED_RESPONSE', async () => {
    const undocumented = await caught(
      jsonResponse({ defined: false, code: 'INTERNAL_SERVER_ERROR', status: 500, message: 'Internal' }, 500),
    )

    const page = await caught(new Response('<html>Bad gateway</html>', { status: 502 }))

    expect(undocumented.code).toBe('UNEXPECTED_RESPONSE')
    expect(undocumented.message).toBe('Internal')
    expect(page.code).toBe('UNEXPECTED_RESPONSE')
    expect(page.status).toBe(502)
  })

  test('a Retry-After header fills retryAfterSeconds when the body has none', async () => {
    const error = await caught(new Response('slow down', { status: 429, headers: { 'retry-after': '30' } }))

    expect(error.retryAfterSeconds).toBe(30)
  })

  test('a success that is not JSON is UNEXPECTED_RESPONSE', async () => {
    const error = await caught(new Response('ok', { status: 200 }))

    expect(error.code).toBe('UNEXPECTED_RESPONSE')
  })
})

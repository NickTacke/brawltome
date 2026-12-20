import { afterEach, describe, expect, jest, test } from 'bun:test'
import { BrawltomeApiError, createClient } from '../src'
import { createFetchMock, jsonResponse, parseBody, parseId } from './fetch-mock'

const key = 'bt_0123456789abcdefghijklmnopqrstuv'

const rateLimited = (retryAfterSeconds: number) =>
  jsonResponse(
    { defined: true, code: 'RATE_LIMITED', status: 429, message: 'Too many requests', data: { retryAfterSeconds } },
    429,
  )

// lets the client's awaited fetch and json settle before the clock moves on
async function settle(): Promise<void> {
  for (let turn = 0; turn < 10; turn += 1) {
    await Promise.resolve()
  }
}

// headers arrive, then the body stalls until the signal aborts, and fails the read with an error of its own
function stalledBody(signal: AbortSignal): Response {
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      signal.addEventListener('abort', () => controller.error(new TypeError('body stream aborted')), { once: true })
    },
  })

  return new Response(body, { status: 200, headers: { 'content-type': 'application/json' } })
}

afterEach(() => {
  jest.useRealTimers()
})

describe('waitForParse', () => {
  test('polls at the interval until the parse is done', async () => {
    jest.useFakeTimers()

    const mock = createFetchMock([
      jsonResponse(parseBody('queued')),
      jsonResponse(parseBody('queued')),
      jsonResponse(parseBody('done')),
    ])

    const client = createClient({ key, fetch: mock.fetch })
    const waiting = client.waitForParse(parseId)

    await settle()
    expect(mock.requests).toHaveLength(1)

    jest.advanceTimersByTime(9_999)
    await settle()
    expect(mock.requests).toHaveLength(1)

    jest.advanceTimersByTime(1)
    await settle()
    expect(mock.requests).toHaveLength(2)

    jest.advanceTimersByTime(10_000)

    const parse = await waiting

    expect(parse.status).toBe('done')
    expect(mock.requests).toHaveLength(3)
  })

  test('returns a failed or expired parse without throwing', async () => {
    const failed = createFetchMock([jsonResponse(parseBody('failed'))])
    const expired = createFetchMock([jsonResponse(parseBody('expired'))])

    const failedParse = await createClient({ key, fetch: failed.fetch }).waitForParse(parseId)
    const expiredParse = await createClient({ key, fetch: expired.fetch }).waitForParse(parseId)

    expect(failedParse.failure).toBe('parse-failed')
    expect(expiredParse.status).toBe('expired')
  })

  test('waits retryAfterSeconds after RATE_LIMITED when that is longer than the interval', async () => {
    jest.useFakeTimers()

    const mock = createFetchMock([rateLimited(60), jsonResponse(parseBody('done'))])
    const client = createClient({ key, fetch: mock.fetch })
    const waiting = client.waitForParse(parseId, { intervalMs: 1_000 })

    await settle()
    jest.advanceTimersByTime(59_999)
    await settle()
    expect(mock.requests).toHaveLength(1)

    jest.advanceTimersByTime(1)

    expect((await waiting).status).toBe('done')
  })

  test('throws any other error', async () => {
    const mock = createFetchMock([
      jsonResponse({ defined: true, code: 'NOT_FOUND', status: 404, message: 'You have no parse with this id' }, 404),
    ])

    const error = await createClient({ key, fetch: mock.fetch })
      .waitForParse(parseId)
      .catch((error_: unknown) => error_)

    expect(error).toBeInstanceOf(BrawltomeApiError)
    expect((error as BrawltomeApiError).code).toBe('NOT_FOUND')
  })

  test('gives up with a TimeoutError after timeoutMs', async () => {
    const mock = createFetchMock(Array.from({ length: 20 }, () => () => jsonResponse(parseBody('queued'))))
    const client = createClient({ key, fetch: mock.fetch })

    const error = await client
      .waitForParse(parseId, { intervalMs: 5, timeoutMs: 30 })
      .catch((error_: unknown) => error_)

    expect((error as Error).name).toBe('TimeoutError')
  })

  test('throws the abort reason when the signal aborts while the body is read', async () => {
    const controller = new AbortController()
    const mock = createFetchMock([stalledBody(controller.signal)])
    const client = createClient({ key, fetch: mock.fetch })
    const waiting = client.waitForParse(parseId, { signal: controller.signal }).catch((error_: unknown) => error_)

    await settle()
    controller.abort(new Error('caller gave up'))

    expect(await waiting).toEqual(new Error('caller gave up'))
  })

  test('throws a TimeoutError when timeoutMs runs out while the body is read', async () => {
    const mock = createFetchMock([(init) => stalledBody(init.signal as AbortSignal)])
    const client = createClient({ key, fetch: mock.fetch })

    const error = await client.waitForParse(parseId, { timeoutMs: 20 }).catch((error_: unknown) => error_)

    expect((error as Error).name).toBe('TimeoutError')
  })

  test('stops when the signal aborts, and passes the signal to fetch', async () => {
    const controller = new AbortController()
    const mock = createFetchMock([jsonResponse(parseBody('queued'))])
    const client = createClient({ key, fetch: mock.fetch })
    const waiting = client.waitForParse(parseId, { signal: controller.signal }).catch((error_: unknown) => error_)

    await settle()
    controller.abort()

    const error = await waiting

    expect((error as Error).name).toBe('AbortError')
    expect(mock.requests[0]?.init.signal).toBeInstanceOf(AbortSignal)
  })
})

import { afterEach, beforeEach, describe, expect, mock, test } from 'bun:test'
import { verifyTurnstileResult } from '../src/auth/turnstile'

describe('verifyTurnstileResult', () => {
  const logger = { error: mock(() => undefined) }
  const options = { secret: 'test-secret', logger }
  const originalFetch = globalThis.fetch

  function stubFetch(respond: () => Promise<Response>) {
    const fetchMock = mock(respond)

    globalThis.fetch = fetchMock as unknown as typeof fetch

    return fetchMock
  }

  beforeEach(() => {
    logger.error.mockClear()
  })

  afterEach(() => {
    globalThis.fetch = originalFetch
  })

  test('accepts a token the verifier marks as passed', async () => {
    stubFetch(() => Promise.resolve(new Response(JSON.stringify({ success: true }), { status: 200 })))

    expect(await verifyTurnstileResult('valid-token', '1.2.3.4', options)).toBe('valid')
  })

  test('rejects a token the verifier marks as failed', async () => {
    stubFetch(() => Promise.resolve(new Response(JSON.stringify({ success: false }), { status: 200 })))

    expect(await verifyTurnstileResult('bad-token', '1.2.3.4', options)).toBe('invalid')
  })

  test('sends the configured secret to the verifier', async () => {
    const fetchMock = stubFetch(() => Promise.resolve(new Response(JSON.stringify({ success: true }), { status: 200 })))

    await verifyTurnstileResult('token', '1.2.3.4', options)

    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]

    expect(JSON.parse(String(init.body))).toEqual({ secret: 'test-secret', response: 'token', remoteip: '1.2.3.4' })
  })

  test('distinguishes verifier failure from invalid challenge', async () => {
    stubFetch(() => Promise.resolve(new Response('unavailable', { status: 503 })))

    expect(await verifyTurnstileResult('token', '1.2.3.4', options)).toBe('unavailable')
  })

  test('reports the verifier as unavailable on a network error', async () => {
    stubFetch(() => Promise.reject(new Error('network error')))

    expect(await verifyTurnstileResult('token', '1.2.3.4', options)).toBe('unavailable')

    expect(logger.error).toHaveBeenCalledWith('turnstile.verification_failed', expect.any(Error), {
      failure: 'network error',
    })
  })

  test('passes every challenge without a secret, without calling the verifier', async () => {
    const fetchMock = stubFetch(() => Promise.reject(new Error('should not be called')))

    expect(await verifyTurnstileResult('any-token', '1.2.3.4', { secret: null, logger })).toBe('valid')
    expect(fetchMock).not.toHaveBeenCalled()
  })
})

import { afterEach, beforeEach, describe, expect, mock, spyOn, test } from 'bun:test'
import { loadAccountThemes, themeWriteSchema, writeThemeForVisitor } from '../src/server/account-themes'
import { siteTelemetry } from '../src/server/telemetry'

const apiUrl = 'http://api.test'
const token = 'raw-session-token'
const id = 'a0a0a0a0-0000-4000-8000-000000000001'
const theme = { id, name: 'Night', page: '#101010', accent: '#ffc799' }
const themes = { selectedId: id, saved: [theme] }
const originalFetch = globalThis.fetch
const originalApiUrl = process.env.INTERNAL_API_URL
const originalSecret = process.env.INTERNAL_API_SECRET

let logError: ReturnType<typeof spyOn>

function stubApi(status: number, body: unknown) {
  const calls: Array<{ path: string; method: string; body: unknown; session: string | null }> = []

  const stub = async (input: string | URL | Request, init: RequestInit = {}) => {
    const sentBody = typeof init.body === 'string' ? JSON.parse(init.body) : undefined
    const session = new Headers(init.headers).get('x-visitor-session')

    calls.push({
      path: String(input).replace(`${apiUrl}/v1`, ''),
      method: init.method ?? 'GET',
      body: sentBody,
      session,
    })

    return new Response(JSON.stringify(body), { status })
  }

  globalThis.fetch = mock(stub) as unknown as typeof fetch

  return calls
}

function restore(name: 'INTERNAL_API_URL' | 'INTERNAL_API_SECRET', value: string | undefined) {
  if (value === undefined) {
    delete process.env[name]
  } else {
    process.env[name] = value
  }
}

const request = { session: { token, drop: () => undefined }, isSameOrigin: true }

beforeEach(() => {
  process.env.INTERNAL_API_URL = apiUrl
  process.env.INTERNAL_API_SECRET = 'test-secret'
  logError = spyOn(siteTelemetry.logger, 'error').mockImplementation(() => undefined)
})

afterEach(() => {
  globalThis.fetch = originalFetch
  mock.restore()
  restore('INTERNAL_API_URL', originalApiUrl)
  restore('INTERNAL_API_SECRET', originalSecret)
})

describe('loadAccountThemes', () => {
  test('reads them for the session', async () => {
    const calls = stubApi(200, themes)

    expect(await loadAccountThemes(token)).toEqual(themes)
    expect(calls).toEqual([{ path: '/account/themes', method: 'GET', body: undefined, session: token }])
  })

  test('asks nothing without a session', async () => {
    const calls = stubApi(200, themes)

    expect(await loadAccountThemes(undefined)).toBeNull()
    expect(calls).toEqual([])
  })

  test('has none for a session that ended, without logging a failure', async () => {
    stubApi(401, {})

    expect(await loadAccountThemes(token)).toBeNull()
    expect(logError).not.toHaveBeenCalled()
  })

  test('has none when the api fails, and logs it', async () => {
    stubApi(500, {})

    expect(await loadAccountThemes(token)).toBeNull()
    expect(logError).toHaveBeenCalled()
  })
})

describe('writeThemeForVisitor', () => {
  test('sends each kind of change to its own path', async () => {
    const calls = stubApi(200, themes)

    expect(await writeThemeForVisitor({ kind: 'save', theme }, request)).toEqual({ kind: 'saved' })
    await writeThemeForVisitor({ kind: 'delete', id }, request)
    await writeThemeForVisitor({ kind: 'select', id: 'midnight' }, request)

    const { id: _id, ...body } = theme

    expect(calls).toEqual([
      { path: `/account/themes/${id}`, method: 'PUT', body, session: token },
      { path: `/account/themes/${id}`, method: 'DELETE', body: undefined, session: token },
      { path: '/account/theme', method: 'PUT', body: { id: 'midnight' }, session: token },
    ])
  })

  test('answers signed out for a session that ended, without logging a failure', async () => {
    stubApi(401, {})

    expect(await writeThemeForVisitor({ kind: 'delete', id }, request)).toEqual({ kind: 'signedOut' })
    expect(logError).not.toHaveBeenCalled()
  })

  test('refuses a request from another site before the api sees it', async () => {
    const calls = stubApi(200, themes)
    const answer = await writeThemeForVisitor({ kind: 'delete', id }, { ...request, isSameOrigin: false })

    expect(answer).toEqual({ kind: 'failed' })
    expect(calls).toEqual([])
  })

  test('says when there is no session or the api refuses', async () => {
    stubApi(404, {})

    const noSession = { session: { token: undefined, drop: () => undefined }, isSameOrigin: true }

    expect(await writeThemeForVisitor({ kind: 'delete', id }, noSession)).toEqual({ kind: 'signedOut' })
    expect(await writeThemeForVisitor({ kind: 'select', id }, request)).toEqual({ kind: 'failed' })
  })

  test('only takes ids that fit in a path', () => {
    expect(themeWriteSchema.safeParse({ kind: 'delete', id: '../theme' }).success).toBe(false)
    expect(themeWriteSchema.safeParse({ kind: 'save', theme: { ...theme, id: '../x' } }).success).toBe(false)
    expect(themeWriteSchema.safeParse({ kind: 'save', theme }).success).toBe(true)
  })
})

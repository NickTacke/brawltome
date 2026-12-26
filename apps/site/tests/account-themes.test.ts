import { describe, expect, test } from 'bun:test'
import { loadAccountThemes, themeWriteSchema, writeThemeForVisitor } from '../src/server/account-themes'
import { siteTelemetry } from '../src/server/telemetry'
import type { StubCall } from './api-stub'
import { stubApi, useApiSettings } from './api-stub'

const token = 'raw-session-token'
const id = 'a0a0a0a0-0000-4000-8000-000000000001'
const theme = { id, name: 'Night', page: '#101010', accent: '#ffc799' }
const themes = { selectedId: id, saved: [theme] }

function sentCalls(calls: StubCall[]) {
  return calls.map(({ path, method, body, headers }) => ({
    path,
    method,
    body,
    session: headers.get('x-visitor-session'),
  }))
}

const request = { session: { token, drop: () => undefined }, isSameOrigin: true }

describe('loadAccountThemes', () => {
  useApiSettings()

  test('reads them for the session', async () => {
    const calls = stubApi(200, themes)

    expect(await loadAccountThemes(token)).toEqual(themes)
    expect(sentCalls(calls)).toEqual([{ path: '/account/themes', method: 'GET', body: undefined, session: token }])
  })

  test('asks nothing without a session', async () => {
    const calls = stubApi(200, themes)

    expect(await loadAccountThemes(undefined)).toBeNull()
    expect(calls).toEqual([])
  })

  test('has none for a session that ended, without logging a failure', async () => {
    stubApi(401, {})

    expect(await loadAccountThemes(token)).toBeNull()
    expect(siteTelemetry.logger.error).not.toHaveBeenCalled()
  })

  test('has none when the api fails, and logs it', async () => {
    stubApi(500, {})

    expect(await loadAccountThemes(token)).toBeNull()
    expect(siteTelemetry.logger.error).toHaveBeenCalled()
  })
})

describe('writeThemeForVisitor', () => {
  useApiSettings()

  test('sends each kind of change to its own path', async () => {
    const calls = stubApi(200, themes)

    expect(await writeThemeForVisitor({ kind: 'save', theme }, request)).toEqual({ kind: 'saved' })
    await writeThemeForVisitor({ kind: 'delete', id }, request)
    await writeThemeForVisitor({ kind: 'select', id: 'midnight' }, request)

    const { id: _id, ...body } = theme

    expect(sentCalls(calls)).toEqual([
      { path: `/account/themes/${id}`, method: 'PUT', body, session: token },
      { path: `/account/themes/${id}`, method: 'DELETE', body: undefined, session: token },
      { path: '/account/theme', method: 'PUT', body: { id: 'midnight' }, session: token },
    ])
  })

  test('answers signed out for a session that ended, without logging a failure', async () => {
    stubApi(401, {})

    expect(await writeThemeForVisitor({ kind: 'delete', id }, request)).toEqual({ kind: 'signedOut' })
    expect(siteTelemetry.logger.error).not.toHaveBeenCalled()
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

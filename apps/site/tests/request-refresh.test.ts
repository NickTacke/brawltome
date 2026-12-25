import { afterEach, beforeEach, describe, expect, test } from 'bun:test'
import { requestRefresh } from '../src/server/request-refresh'
import type { Visitor } from '../src/server/visitor-headers'
import { restoreSetting, stubApi, useApiSettings } from './api-stub'

const originalSiteKey = process.env.TURNSTILE_SITE_KEY

function createVisitor(refreshTrust?: string): Visitor & { kept: string[] } {
  const kept: string[] = []

  return {
    headers: { 'x-visitor-real-ip': '198.51.100.20' },
    refreshTrust,
    keepRefreshTrust: (token) => kept.push(token),
    kept,
  }
}

const operationId = '2ef5a585-e8b9-46df-8f95-53d03af42d11'
const accepted = { outcome: 'accepted', operationId, retry: { kind: 'poll', afterSeconds: 2 } }

describe('requestRefresh', () => {
  useApiSettings()

  beforeEach(() => {
    process.env.TURNSTILE_SITE_KEY = 'site-key'
  })

  afterEach(() => restoreSetting('TURNSTILE_SITE_KEY', originalSiteKey))

  test('asks the api on behalf of the visitor', async () => {
    const calls = stubApi(200, { refresh: accepted, refreshTrust: null })

    await requestRefresh('players', { id: 7, turnstileToken: 'answer' }, createVisitor('trust'))

    expect(calls[0]?.path).toBe('/players/7/refresh')
    expect(calls[0]?.body).toEqual({ turnstileToken: 'answer', refreshTrust: 'trust' })
    expect(calls[0]?.headers.get('x-visitor-real-ip')).toBe('198.51.100.20')
  })

  test('a started refresh tells the page when to look again', async () => {
    stubApi(200, { refresh: accepted, refreshTrust: null })

    expect(await requestRefresh('clans', { id: 77 }, createVisitor())).toEqual({
      kind: 'refreshing',
      pollAfterSeconds: 2,
    })
  })

  test('fresh data needs nothing', async () => {
    stubApi(200, { refresh: { outcome: 'notNeeded', retry: { kind: 'none' } }, refreshTrust: null })

    expect(await requestRefresh('players', { id: 7 }, createVisitor())).toEqual({ kind: 'fresh' })
  })

  test('a challenge comes with the public site key', async () => {
    stubApi(200, { refresh: { outcome: 'verificationRequired', retry: { kind: 'verify' } }, refreshTrust: null })

    expect(await requestRefresh('players', { id: 7 }, createVisitor())).toEqual({ kind: 'verify', siteKey: 'site-key' })
  })

  test('an admission refusal comes with the wait', async () => {
    stubApi(200, {
      refresh: { outcome: 'rateLimited', retry: { kind: 'after', afterSeconds: 900 } },
      refreshTrust: null,
    })

    expect(await requestRefresh('players', { id: 7 }, createVisitor())).toEqual({
      kind: 'refused',
      retryAfterSeconds: 900,
    })
  })

  test('keeps the trust the api grants', async () => {
    stubApi(200, { refresh: accepted, refreshTrust: 'granted-token' })
    const visitor = createVisitor()

    await requestRefresh('players', { id: 7, turnstileToken: 'answer' }, visitor)

    expect(visitor.kept).toEqual(['granted-token'])
  })

  test('an api failure answers unavailable without the upstream detail', async () => {
    stubApi(503, { detail: 'upstream detail' })

    const answer = await requestRefresh('players', { id: 7 }, createVisitor())

    expect(answer).toEqual({ kind: 'unavailable', retryAfterSeconds: 30 })
    expect(JSON.stringify(answer)).not.toContain('upstream detail')
  })
})

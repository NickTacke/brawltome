import { describe, expect, mock, test } from 'bun:test'
import { recordView } from '../src/server/record-view'
import type { Visitor } from '../src/server/visitor-headers'
import { stubCalls, useApiSettings } from './api-stub'

const visitor: Visitor = {
  headers: { 'x-visitor-real-ip': '198.51.100.20', 'x-visitor-user-agent': 'Mozilla/5.0' },
  refreshTrust: undefined,
  keepRefreshTrust: () => {},
}

describe('recordView', () => {
  useApiSettings()

  test('counts the view for the visitor', async () => {
    const calls = stubCalls(() => ({ status: 200, body: { recorded: true } }))

    await recordView(7, visitor)

    expect(calls[0]).toMatchObject({ method: 'POST', path: '/players/7/views' })
    expect(calls[0]?.headers.get('x-visitor-real-ip')).toBe('198.51.100.20')
    expect(calls[0]?.headers.get('x-visitor-user-agent')).toBe('Mozilla/5.0')
  })

  test('an api failure never reaches the page', async () => {
    stubCalls(() => ({ status: 503, body: 'upstream detail' }))

    expect(await recordView(7, visitor)).toBeUndefined()
  })

  test('an unreachable api never reaches the page', async () => {
    globalThis.fetch = mock(() => Promise.reject(new Error('connect failed'))) as unknown as typeof fetch

    expect(await recordView(7, visitor)).toBeUndefined()
  })
})

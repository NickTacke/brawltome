import { describe, expect, test } from 'bun:test'
import { pinForVisitor, reorderPinsForVisitor, signOutVisitor, unpinForVisitor } from '../src/server/account-writes'
import { stubApi, useApiSettings } from './api-stub'

const token = 'raw-session-token'
const pinnedAt = '2026-11-01T12:00:00.000Z'

function writeRequest({ hasSession = true, isSameOrigin = true } = {}) {
  const drops: number[] = []
  const session = { token: hasSession ? token : undefined, drop: () => drops.push(1) }

  return { request: { session, isSameOrigin }, drops }
}

const pins = [
  { brawlhallaId: 8, order: 0, pinnedAt },
  { brawlhallaId: 9, order: 1, pinnedAt },
]

describe('pinForVisitor', () => {
  useApiSettings()

  test('pins with the visitor session and answers the new order', async () => {
    const calls = stubApi(200, pins)

    const answer = await pinForVisitor(9, writeRequest().request)

    expect(answer).toEqual({ kind: 'saved', pinOrder: [8, 9] })
    expect(calls[0]).toMatchObject({ method: 'POST', path: '/account/pinned-players', body: { brawlhallaId: 9 } })
    expect(calls[0]?.headers.get('x-visitor-session')).toBe(token)
  })

  test('refuses a request from another site without calling the api', async () => {
    const calls = stubApi(200, pins)

    expect(await pinForVisitor(9, writeRequest({ isSameOrigin: false }).request)).toEqual({ kind: 'failed' })
    expect(calls).toEqual([])
  })

  test('answers signed out without a session', async () => {
    const calls = stubApi(200, pins)

    expect(await pinForVisitor(9, writeRequest({ hasSession: false }).request)).toEqual({ kind: 'signedOut' })
    expect(calls).toEqual([])
  })

  test('answers failed when the api refuses a pin past the limit', async () => {
    stubApi(400, { message: 'Pinned Players cannot exceed 20' })

    expect(await pinForVisitor(9, writeRequest().request)).toEqual({ kind: 'failed' })
  })
})

describe('unpinForVisitor', () => {
  useApiSettings()

  test('unpins with the visitor session and answers the new order', async () => {
    const calls = stubApi(200, pins)

    const answer = await unpinForVisitor(7, writeRequest().request)

    expect(answer).toEqual({ kind: 'saved', pinOrder: [8, 9] })
    expect(calls.map(({ method, path }) => `${method} ${path}`)).toEqual(['DELETE /account/pinned-players/7'])
    expect(calls[0]?.headers.get('x-visitor-session')).toBe(token)
  })

  test('refuses a request from another site without calling the api', async () => {
    const calls = stubApi(200, pins)

    const answer = await unpinForVisitor(7, writeRequest({ isSameOrigin: false }).request)

    expect(answer).toEqual({ kind: 'failed' })
    expect(calls).toEqual([])
  })

  test('answers signed out without a session', async () => {
    const calls = stubApi(200, pins)

    expect(await unpinForVisitor(7, writeRequest({ hasSession: false }).request)).toEqual({ kind: 'signedOut' })
    expect(calls).toEqual([])
  })

  test('answers signed out when the session ended elsewhere', async () => {
    stubApi(401, { detail: 'upstream secret' })

    expect(await unpinForVisitor(7, writeRequest().request)).toEqual({ kind: 'signedOut' })
  })

  test('answers failed, without upstream detail, when the api fails', async () => {
    stubApi(500, { detail: 'upstream secret' })

    expect(await unpinForVisitor(7, writeRequest().request)).toEqual({ kind: 'failed' })
  })
})

describe('reorderPinsForVisitor', () => {
  useApiSettings()

  test('sends the whole order with the visitor session', async () => {
    const calls = stubApi(200, pins)

    const answer = await reorderPinsForVisitor([8, 9], writeRequest().request)

    expect(answer).toEqual({ kind: 'saved', pinOrder: [8, 9] })
    expect(calls[0]).toMatchObject({ method: 'PUT', path: '/account/pinned-players', body: { brawlhallaIds: [8, 9] } })
    expect(calls[0]?.headers.get('x-visitor-session')).toBe(token)
  })

  test('refuses a request from another site without calling the api', async () => {
    const calls = stubApi(200, pins)

    expect(await reorderPinsForVisitor([8, 9], writeRequest({ isSameOrigin: false }).request)).toEqual({
      kind: 'failed',
    })

    expect(calls).toEqual([])
  })

  test('answers failed when the api refuses the order', async () => {
    stubApi(400, { message: 'Pinned Player order must contain the complete pinned collection' })

    expect(await reorderPinsForVisitor([8], writeRequest().request)).toEqual({ kind: 'failed' })
  })
})

describe('signOutVisitor', () => {
  useApiSettings()

  test('ends the session on the api, then clears the cookie', async () => {
    const calls = stubApi(200, { status: 'signedOut' })
    const { request, drops } = writeRequest()

    expect(await signOutVisitor(request)).toEqual({ kind: 'signedOut' })
    expect(calls.map(({ method, path }) => `${method} ${path}`)).toEqual(['POST /account/sign-out'])
    expect(calls[0]?.headers.get('x-visitor-session')).toBe(token)
    expect(drops).toEqual([1])
  })

  // the cookie stays so the visitor can try again
  test('keeps the cookie when the api fails', async () => {
    stubApi(500, {})
    const { request, drops } = writeRequest()

    expect(await signOutVisitor(request)).toEqual({ kind: 'failed' })
    expect(drops).toEqual([])
  })

  test('refuses a request from another site, leaving the session and cookie alone', async () => {
    const calls = stubApi(200, { status: 'signedOut' })
    const { request, drops } = writeRequest({ isSameOrigin: false })

    expect(await signOutVisitor(request)).toEqual({ kind: 'failed' })
    expect(calls).toEqual([])
    expect(drops).toEqual([])
  })

  test('answers signed out without a session', async () => {
    const calls = stubApi(200, { status: 'signedOut' })

    expect(await signOutVisitor(writeRequest({ hasSession: false }).request)).toEqual({ kind: 'signedOut' })
    expect(calls).toEqual([])
  })
})

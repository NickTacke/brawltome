import { afterEach, beforeEach, describe, expect, test } from 'bun:test'
import { Route } from '../src/routes/desktop.link'
import { approveLinkForVisitor, denyLinkForVisitor } from '../src/server/desktop-link-writes'
import { loadDesktopLink } from '../src/server/load-desktop-link'
import { readSignedInPcs, signOutPcForVisitor } from '../src/server/signed-in-pcs'
import type { StubAnswer } from './api-stub'
import { restoreSetting, stubApi, stubCalls, useApiSettings } from './api-stub'

const token = 'raw-session-token'
const code = 'ABCD-2345'
const tokenId = '5f689990-dc60-4d70-bd1c-7b49b89786b7'
const originalPublicApiUrl = process.env.PUBLIC_API_URL

const account = {
  id: '2f1b5ca7-0c73-4ac8-93ea-a22a663cb295',
  displayName: 'Ada',
  avatarUrl: null,
  createdAt: '2025-03-12T10:00:00.000Z',
}

const signedIn = { status: 'signedIn', account, sessionExpiresAt: '2026-11-20T12:00:00.000Z' }
const found = { userCode: code, deviceName: 'DESKTOP-7QK2', expiresAt: '2026-11-01T12:10:00.000Z' }

const session = { token, keepUntil: () => undefined }

function request({ hasSession = true, isSameOrigin = true } = {}) {
  return { session: { token: hasSession ? token : undefined, drop: () => undefined }, isSameOrigin }
}

function stubLink(link: StubAnswer) {
  return stubCalls(({ path }) => (path === '/account' ? { status: 200, body: signedIn } : link))
}

describe('the address of the approve page', () => {
  const validateSearch = Route.options.validateSearch as unknown as (search: Record<string, unknown>) => {
    code?: string
  }

  test('keeps a code and nothing else', () => {
    expect(validateSearch({ code }).code).toBe(code)
    expect(validateSearch({ code: 23_456_789 }).code).toBe('23456789')
    expect(validateSearch({ code: '//evil.example' }).code).toBeUndefined()
    expect(validateSearch({}).code).toBeUndefined()
  })

  const headers = Route.options.headers as unknown as () => Record<string, string>

  test('is in no frame of another page', () => {
    expect(headers()['content-security-policy']).toBe("frame-ancestors 'none'")
  })

  test('is kept out of shared caches', () => {
    expect(headers()['cache-control']).toBe('private, no-store')
  })
})

describe('loadDesktopLink', () => {
  useApiSettings()

  beforeEach(() => {
    process.env.PUBLIC_API_URL = 'https://api.brawltome.app'
  })

  afterEach(() => restoreSetting('PUBLIC_API_URL', originalPublicApiUrl))

  test('asks a signed out visitor to sign in and come back with the code', async () => {
    const calls = stubApi(500, {})

    expect(await loadDesktopLink(code, { ...session, token: undefined })).toEqual({
      kind: 'signedOut',
      signInUrl: `https://api.brawltome.app/auth/discord/login?from=desktop-link&code=${code}`,
    })

    expect(calls).toEqual([])
  })

  test('sends nobody to sign in for an address without a code', async () => {
    expect(await loadDesktopLink(null, { ...session, token: undefined })).toEqual({ kind: 'expired' })
  })

  test('asks about a waiting link, with the account and the pc', async () => {
    const calls = stubLink({ status: 200, body: { status: 'waiting', ...found } })

    expect(await loadDesktopLink(code, session)).toEqual({
      kind: 'waiting',
      question: { code, deviceName: 'DESKTOP-7QK2', account: { id: account.id, displayName: 'Ada', avatarUrl: null } },
    })

    expect(calls.at(-1)?.path).toBe(`/account/desktop-link?code=${code}`)
    expect(calls.at(-1)?.headers.get('x-visitor-session')).toBe(token)
  })

  test.each([
    ['approved', 'approved'],
    ['claimed', 'approved'],
    ['denied', 'denied'],
  ] as const)('says what came of a link that is %s', async (status, kind) => {
    stubLink({ status: 200, body: { status, ...found } })

    expect(await loadDesktopLink(code, session)).toEqual({ kind })
  })

  test.each(['expired', 'takenByAnother'] as const)('says so when the link is %s', async (status) => {
    stubLink({ status: 200, body: { status } })

    expect(await loadDesktopLink(code, session)).toEqual({ kind: status })
  })

  test('fails without the detail when the api does, as an expired link would send the player back to the app', async () => {
    stubLink({ status: 503, body: {} })

    await expect(loadDesktopLink(code, session)).rejects.toThrow('load desktop link: the link could not be read')
  })
})

describe('answering a link', () => {
  useApiSettings()

  const approval = { code, accountId: account.id }

  test('approves with the visitor session', async () => {
    const calls = stubApi(200, { outcome: 'approved' })

    expect(await approveLinkForVisitor(approval, request())).toEqual({ kind: 'approved' })
    expect(calls[0]).toMatchObject({ method: 'POST', path: '/account/desktop-link/approve', body: approval })
    expect(calls[0]?.headers.get('x-visitor-session')).toBe(token)
  })

  test('denies on its own path', async () => {
    const calls = stubApi(200, { outcome: 'denied' })

    expect(await denyLinkForVisitor(code, request())).toEqual({ kind: 'denied' })
    expect(calls[0]).toMatchObject({ method: 'POST', path: '/account/desktop-link/deny', body: { code } })
  })

  test('says that the app is signed in when a cancel came too late', async () => {
    stubApi(200, { outcome: 'alreadyApproved' })

    expect(await denyLinkForVisitor(code, request())).toEqual({ kind: 'approved' })
  })

  test('says when another account was faster, for both answers', async () => {
    stubApi(200, { outcome: 'takenByAnother' })

    expect(await approveLinkForVisitor(approval, request())).toEqual({ kind: 'takenByAnother' })
    expect(await denyLinkForVisitor(code, request())).toEqual({ kind: 'takenByAnother' })
  })

  test('loads the page again when the visitor has another account by now', async () => {
    stubApi(200, { outcome: 'otherAccount' })

    expect(await approveLinkForVisitor(approval, request())).toEqual({ kind: 'signedOut' })
  })

  test('refuses an approval from another site without calling the api', async () => {
    const calls = stubApi(200, { outcome: 'approved' })

    expect(await approveLinkForVisitor(approval, request({ isSameOrigin: false }))).toEqual({ kind: 'failed' })
    expect(calls).toEqual([])
  })

  test('is signed out without a session and when the api no longer takes it', async () => {
    stubApi(401, {})

    expect(await approveLinkForVisitor(approval, request({ hasSession: false }))).toEqual({ kind: 'signedOut' })
    expect(await approveLinkForVisitor(approval, request())).toEqual({ kind: 'signedOut' })
  })
})

describe('the signed-in pcs', () => {
  useApiSettings()

  const pc = { tokenId, deviceName: 'Laptop', createdAt: found.expiresAt, lastUsedAt: found.expiresAt }

  test('are read with the visitor session', async () => {
    const calls = stubApi(200, [pc])

    expect(await readSignedInPcs(token)).toEqual({ status: 'loaded', pcs: [pc] })
    expect(calls[0]?.headers.get('x-visitor-session')).toBe(token)
  })

  test('leave the rest of the page standing when they fail', async () => {
    stubApi(500, {})

    expect(await readSignedInPcs(token)).toEqual({ status: 'failed' })
  })

  test('are signed out by their id, also when one was signed out before', async () => {
    const calls = stubApi(200, { isSignedOut: false })

    expect(await signOutPcForVisitor(tokenId, request())).toEqual({ kind: 'removed' })
    expect(calls[0]).toMatchObject({ method: 'POST', path: '/account/desktop-tokens/sign-out', body: { tokenId } })
  })
})

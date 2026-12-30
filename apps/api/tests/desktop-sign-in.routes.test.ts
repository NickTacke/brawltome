import { describe, expect, test } from 'bun:test'
import { createVisitLimiter } from '@brawltome/analytics'
import type { DesktopSignIn } from '@brawltome/desktop-sign-in'
import { createMemorySink, createTelemetry } from '@brawltome/telemetry'
import { readMinimumDesktopVersion } from '../src/desktop/desktop-version'
import { linkRequestsPerMinute, tokenRequestsPerAddress, tokenRequestsPerMinute } from '../src/desktop/sign-in-routes'
import { createDesktopV1Routes, requestsPerMinute } from '../src/routes/desktop-v1.routes'
import { ada, desktopToken, deviceSecret, fakeDesktopSignIn } from './fixtures/desktop-sign-in'
import { fakeLobbyReads } from './fixtures/desktop-stored-data'

type HarnessOptions = {
  desktopSignIn?: DesktopSignIn
  canUpload?: (accountId: string) => boolean
  telemetry?: ReturnType<typeof createTelemetry>
}

function createHarness(options: HarnessOptions = {}) {
  const app = createDesktopV1Routes({
    minimumVersion: readMinimumDesktopVersion('0.2.0'),
    lobbyReads: fakeLobbyReads({}).reads,
    readValhallanList: async () => ({ oneVsOne: [], fixedTwoVsTwoTeams: [], soloTwoVsTwo: [] }),
    refresher: { isBudgetOpen: async () => false, request: async () => false },
    limiter: createVisitLimiter(requestsPerMinute, Date.now),
    desktopSignIn: options.desktopSignIn ?? fakeDesktopSignIn().desktopSignIn,
    siteOrigin: 'https://brawltome.app',
    canUpload: options.canUpload ?? (() => true),
    replays: null,
    linkLimiter: createVisitLimiter(linkRequestsPerMinute, Date.now),
    tokenLimiter: createVisitLimiter(tokenRequestsPerMinute, Date.now),
    tokenAddressLimiter: createVisitLimiter(tokenRequestsPerAddress, Date.now),
    telemetry: options.telemetry ?? createTelemetry({ service: 'api', drainIntervalMs: 0 }),
  })

  const baseHeaders = { 'x-desktop-version': '0.3.0', 'x-client-ip': '203.0.113.42' }

  function post(path: string, body: unknown, headers: Record<string, string> = {}) {
    const text = typeof body === 'string' ? body : JSON.stringify(body)

    return app.request(path, { method: 'POST', headers: { ...baseHeaders, ...headers }, body: text })
  }

  function callWithToken(method: 'GET' | 'POST', path: string, authorization?: string, version = '0.3.0') {
    const headers = { ...baseHeaders, 'x-desktop-version': version, ...(authorization && { authorization }) }

    return app.request(path, { method, headers })
  }

  return {
    startLink: (body: unknown = { deviceName: 'ADA-PC' }, headers?: Record<string, string>) =>
      post('/link', body, headers),
    poll: (body: unknown = { deviceSecret }, headers?: Record<string, string>) => post('/link/token', body, headers),
    readLobby: () => post('/lobby', { matchType: '1v1', players: [{ brawlhallaId: 7, team: 1 }] }),
    readSession: (authorization?: string, version?: string) => callWithToken('GET', '/session', authorization, version),
    signOut: (authorization?: string, version?: string) =>
      callWithToken('POST', '/session/sign-out', authorization, version),
  }
}

const bearer = `Bearer ${desktopToken}`

describe('linking the desktop app', () => {
  test('a link answers with its code and the approve page on the site', async () => {
    const { desktopSignIn, deviceNames } = fakeDesktopSignIn()
    const response = await createHarness({ desktopSignIn }).startLink()

    expect(response.status).toBe(200)
    expect(response.headers.get('cache-control')).toBe('no-store')

    expect(await response.json()).toEqual({
      deviceSecret,
      userCode: 'ABCD-2345',
      approveUrl: 'https://brawltome.app/desktop/link?code=ABCD-2345',
      intervalSeconds: 3,
      expiresInSeconds: 600,
    })

    expect(deviceNames).toEqual(['ADA-PC'])
  })

  test('a poll says where the link stands, and hands the token over with the account', async () => {
    for (const status of ['waiting', 'denied', 'expired'] as const) {
      const harness = createHarness({ desktopSignIn: fakeDesktopSignIn({ status }).desktopSignIn })
      const response = await harness.poll()

      expect(response.status).toBe(200)
      expect(await response.json()).toEqual({ status, token: null, account: null })
    }

    const approved = fakeDesktopSignIn({ status: 'approved', token: desktopToken, account: ada })
    const response = await createHarness({ desktopSignIn: approved.desktopSignIn }).poll()

    expect(response.headers.get('cache-control')).toBe('no-store')
    expect(await response.json()).toEqual({ status: 'approved', token: desktopToken, account: { name: 'Ada' } })
  })

  test('a body that is no link is refused', async () => {
    const harness = createHarness()

    const refused = [
      await harness.startLink('not json'),
      await harness.startLink({}),
      await harness.startLink({ deviceName: 'x'.repeat(201) }),
      await harness.startLink({ deviceName: 'ADA-PC', padding: 'x'.repeat(2048) }),
      await harness.poll('not json'),
      await harness.poll({ deviceSecret: '' }),
      await harness.poll({ deviceSecret, padding: 'x'.repeat(2048) }),
    ]

    for (const response of refused) {
      expect(response.status).toBe(400)
      expect(await response.json()).toEqual({ error: 'invalid_request' })
    }
  })

  test('starting and asking share 120 requests a minute per address, apart from the lobby', async () => {
    const harness = createHarness()

    expect((await harness.startLink()).status).toBe(200)

    for (let poll = 0; poll < 119; poll++) {
      expect((await harness.poll()).status).toBe(200)
    }

    const limited = await harness.poll()

    expect(limited.status).toBe(429)
    expect(limited.headers.get('retry-after')).toBe('60')
    expect(await limited.json()).toEqual({ error: 'rate_limited' })
    expect((await harness.startLink()).status).toBe(429)

    expect((await harness.readLobby()).status).toBe(200)
    expect((await harness.poll(undefined, { 'x-client-ip': '203.0.113.2' })).status).toBe(200)
  })

  test('one household counts as one address, whichever of its ipv6 addresses asks', async () => {
    const harness = createHarness()

    for (let poll = 0; poll < 120; poll++) {
      await harness.poll(undefined, { 'x-client-ip': `2001:db8:1:2::${poll.toString(16)}` })
    }

    expect((await harness.poll(undefined, { 'x-client-ip': '2001:db8:1:2:aaaa::1' })).status).toBe(429)
    expect((await harness.poll(undefined, { 'x-client-ip': '2001:db8:1:3::1' })).status).toBe(200)
  })
})

describe('the desktop session', () => {
  test('answers whose it is and whether it can upload', async () => {
    const asked: string[] = []

    const harness = createHarness({
      canUpload: (accountId) => {
        asked.push(accountId)

        return asked.length === 1
      },
    })

    expect(await (await harness.readSession(bearer)).json()).toEqual({ account: { name: 'Ada' }, canUpload: true })
    expect(await (await harness.readSession(bearer)).json()).toEqual({ account: { name: 'Ada' }, canUpload: false })
    expect(asked).toEqual([ada.id, ada.id])
  })

  test('without a token that works is signed out', async () => {
    const harness = createHarness()

    for (const authorization of [
      undefined,
      'Bearer',
      'Bearer ',
      desktopToken,
      `Basic ${desktopToken}`,
      'Bearer other',
    ]) {
      for (const response of [await harness.readSession(authorization), await harness.signOut(authorization)]) {
        expect(response.status).toBe(401)
        expect(await response.json()).toEqual({ error: 'signed_out' })
      }
    }
  })

  test('signing out ends the token that asked', async () => {
    const { desktopSignIn, signedOut } = fakeDesktopSignIn()
    const harness = createHarness({ desktopSignIn })
    const response = await harness.signOut(bearer)

    expect(response.status).toBe(204)
    expect(await response.text()).toBe('')
    expect(signedOut).toEqual(['token-1'])
    expect((await harness.readSession(bearer)).status).toBe(401)
  })

  test('takes 60 requests a minute per token', async () => {
    const harness = createHarness()

    for (let request = 0; request < 60; request++) {
      expect((await harness.readSession(bearer)).status).toBe(200)
    }

    expect((await harness.readSession(bearer)).status).toBe(429)
    expect((await harness.signOut(bearer)).status).toBe(429)
  })

  test('stops looking up made-up tokens after 600 a minute from one address', async () => {
    const harness = createHarness()

    for (let request = 0; request < 600; request++) {
      await harness.readSession('Bearer other')
    }

    expect((await harness.readSession('Bearer other')).status).toBe(429)
    expect((await harness.signOut('Bearer other')).status).toBe(429)
  })
})

describe('every desktop sign-in route', () => {
  test('answers 426 to an app that is too old', async () => {
    const harness = createHarness()
    const old = { 'x-desktop-version': '0.1.9' }

    const responses = [
      await harness.startLink(undefined, old),
      await harness.poll(undefined, old),
      await harness.readSession(bearer, '0.1.9'),
      await harness.signOut(bearer, '0.1.9'),
    ]

    expect(responses.map(({ status }) => status)).toEqual([426, 426, 426, 426])
  })

  test('answers 503, never signed out, when the database fails', async () => {
    const fail = async () => {
      throw new Error('database unavailable')
    }

    const harness = createHarness({
      desktopSignIn: { startLink: fail, pollLink: fail, authenticate: fail, signOut: fail },
    })

    const responses = [
      await harness.startLink(),
      await harness.poll(),
      await harness.readSession(bearer),
      await harness.signOut(bearer),
    ]

    for (const response of responses) {
      expect(response.status).toBe(503)
      expect(response.headers.get('retry-after')).toBe('5')
    }
  })

  test('is counted, and logs no secret, token, name, pc or address', async () => {
    const sink = createMemorySink()
    const telemetry = createTelemetry({ service: 'api', sink, drainIntervalMs: 0 })
    const approved = fakeDesktopSignIn({ status: 'approved', token: desktopToken, account: ada })
    const harness = createHarness({ desktopSignIn: approved.desktopSignIn, telemetry })

    await harness.startLink()
    await harness.poll()
    await harness.readSession(bearer)
    await harness.signOut(bearer)
    await harness.readSession(bearer)
    await telemetry.flush(1_000)

    const metrics = telemetry.metrics.snapshot()
    const requests = metrics.find(({ name }) => name === 'desktop_requests_total')?.series ?? []

    expect(requests.map(({ labels, value }) => [labels.endpoint, labels.outcome, value])).toEqual([
      ['link', 'ok', 1],
      ['link_token', 'ok', 1],
      ['session', 'ok', 1],
      ['sign_out', 'ok', 1],
      ['session', 'signed_out', 1],
    ])

    expect(sink.records.map(({ event, attributes }) => [event, attributes])).toEqual([
      ['desktop.link.started', { version: '0.3.0' }],
      ['desktop.link.approved', { version: '0.3.0' }],
      ['desktop.session.signed_out', { version: '0.3.0' }],
    ])

    const everything = JSON.stringify({ logs: sink.records, metrics })

    for (const hidden of [deviceSecret, desktopToken, ada.id, 'Ada', 'ADA-PC', 'ABCD', '203.0.113.42', 'token-1']) {
      expect(everything).not.toContain(hidden)
    }
  })
})

import { afterEach, beforeEach, mock, spyOn } from 'bun:test'
import type { LastSkinsContract } from '@brawltome/contracts'
import { siteTelemetry } from '../src/server/telemetry'

export const apiUrl = 'http://api.test'

export type StubAnswer = { status: number; body: unknown }

// the path is without the api's base
export type StubCall = { url: string; path: string; method: string; body: unknown; headers: Headers }

const originalFetch = globalThis.fetch
const originalApiUrl = process.env.INTERNAL_API_URL
const originalSecret = process.env.INTERNAL_API_SECRET

// assigning undefined would store the text "undefined"
export function restoreSetting(name: string, value: string | undefined) {
  if (value === undefined) {
    delete process.env[name]
  } else {
    process.env[name] = value
  }
}

let lastSkins: LastSkinsContract['skins'] = []

// what the read beside nearly every list of players answers. the stubs below answer it themselves and don't pass it on,
// so a test only names the reads it is about
export function stubLastSkins(skins: LastSkinsContract['skins']) {
  lastSkins = skins
}

// points the api client at a fake api for each test in the file and restores it afterwards
export function useApiSettings() {
  beforeEach(() => {
    process.env.INTERNAL_API_URL = apiUrl
    process.env.INTERNAL_API_SECRET = 'test-internal-secret'
    spyOn(siteTelemetry.logger, 'error').mockImplementation(() => undefined)
  })

  afterEach(() => {
    globalThis.fetch = originalFetch
    lastSkins = []
    restoreSetting('INTERNAL_API_URL', originalApiUrl)
    restoreSetting('INTERNAL_API_SECRET', originalSecret)
    mock.restore()
  })
}

// returns every call the client makes, as it makes them
export function stubCalls(answer: (call: StubCall) => StubAnswer): StubCall[] {
  const calls: StubCall[] = []

  const stub = async (input: string | URL | Request, init: RequestInit = {}) => {
    const url = String(input)

    const call = {
      url,
      path: url.replace(`${apiUrl}/v1`, ''),
      method: init.method ?? 'GET',
      body: typeof init.body === 'string' ? JSON.parse(init.body) : undefined,
      headers: new Headers(init.headers),
    }

    if (call.path.startsWith('/last-skins?')) {
      return Response.json({ skins: lastSkins })
    }

    calls.push(call)

    const { status, body } = answer(call)

    return new Response(JSON.stringify(body), { status })
  }

  globalThis.fetch = mock(stub) as unknown as typeof fetch

  return calls
}

// gives every call the same answer
export function stubApi(status: number, body: unknown): StubCall[] {
  return stubCalls(() => ({ status, body }))
}

// returns the paths asked for, without the api's base
export function stubFetch(answer: (url: string) => StubAnswer): string[] {
  const paths: string[] = []

  stubCalls(({ url, path }) => {
    paths.push(path)

    return answer(url)
  })

  return paths
}

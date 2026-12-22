import type { FetchFunction } from '../src'

export type RecordedRequest = { url: string; init: RequestInit }

export function jsonResponse(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...headers } })
}

// answers each request with the next response in the list, and records what was asked
export function createFetchMock(responses: Array<Response | ((init: RequestInit) => Response)>) {
  const requests: RecordedRequest[] = []

  const fetch: FetchFunction = async (url, init) => {
    requests.push({ url, init })

    const next = responses.shift()

    if (!next) {
      throw new Error(`unexpected request to ${url}`)
    }

    return typeof next === 'function' ? next(init) : next
  }

  return { fetch, requests }
}

export const parseId = '0b7e5c3a-8f1d-4f1e-9a3c-2d6b8e4f1a20'

export type ArtBody = { state: string; manifestUrl: string | null; baseUrl: string | null }

export const artBaseUrl = 'https://art.brawltome.app'

export function artBody(state: string, manifestUrl: string | null = null): ArtBody {
  return { state, manifestUrl, baseUrl: state === 'none' ? null : artBaseUrl }
}

export function parseBody(status: 'queued' | 'done' | 'failed' | 'expired', art: ArtBody | null = null) {
  const isDone = status === 'done'

  return {
    id: parseId,
    status,
    visibility: 'public',
    patch: isDone ? '9.05' : null,
    build: isDone ? '1.2.0' : null,
    isReliable: isDone ? true : null,
    failure: status === 'failed' ? 'parse-failed' : null,
    art: isDone ? art : null,
  }
}

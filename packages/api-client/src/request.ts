import { readErrorResponse } from './errors'
import { readJson } from './read-json'

/** the global `fetch` fits, and so does any function that takes a URL and a `RequestInit` */
export type FetchFunction = (url: string, init: RequestInit) => Promise<Response>

export type RequestJson = <T>(path: string, init?: RequestInit) => Promise<T>

// the key is read on each request, so options with a getter can hand in a new one
export function createRequestJson(options: { key: string; fetch?: FetchFunction }, baseUrl: string): RequestJson {
  const rootUrl = baseUrl.replace(/\/+$/, '')
  // looked up on each call, so a runtime that wants fetch called on globalThis gets that
  const fetchFunction: FetchFunction = options.fetch ?? ((url, init) => fetch(url, init))

  return async function requestJson<T>(path: string, init: RequestInit = {}): Promise<T> {
    const headers = new Headers(init.headers)

    headers.set('authorization', `Bearer ${options.key}`)
    headers.set('accept', 'application/json')

    const response = await fetchFunction(`${rootUrl}${path}`, { ...init, headers })

    if (!response.ok) {
      throw await readErrorResponse(response)
    }

    return readJson<T>(response)
  }
}

// values that are undefined stay out of the address
export function withQuery(path: string, values: Record<string, string | number | undefined>): string {
  const parameters = new URLSearchParams()

  for (const [name, value] of Object.entries(values)) {
    if (value !== undefined) {
      parameters.set(name, String(value))
    }
  }

  return parameters.size === 0 ? path : `${path}?${parameters}`
}

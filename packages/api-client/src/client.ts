import { readErrorResponse } from './errors'
import { readJson } from './read-json'
import type { Replay } from './replay'
import { createReplayReader } from './replay'
import type { ParseStatus, ReplayArt, ReplayData, ReplayParse, ReplayTimeline, ReplayVisibility } from './types'
import type { WaitOptions } from './wait'
import { waitUntilFinished } from './wait'

export const DEFAULT_BASE_URL = 'https://api.brawltome.app/v1'

/** the global `fetch` fits, and so does any function that takes a URL and a `RequestInit` */
export type FetchFunction = (url: string, init: RequestInit) => Promise<Response>

export type ClientOptions = {
  /** your replay-api key, `bt_` and 32 letters or digits; keep it on your server */
  key: string
  /** `https://api.brawltome.app/v1` when left out */
  baseUrl?: string
  fetch?: FetchFunction
}

export type ReplayFile = Blob | Uint8Array | ArrayBuffer

export type UploadOptions = {
  /** `match.replay` when left out */
  fileName?: string
  /** `private` keeps the match off BrawlTome. left out, a new file is `public` and one sent before stays as it was */
  visibility?: ReplayVisibility
}

export type BrawltomeClient = {
  /** a string is the file's name */
  uploadReplay(file: ReplayFile, options?: UploadOptions | string): Promise<ReplayParse>
  /** hides a replay you sent from BrawlTome, or shows it there again; resolves once it is */
  setVisibility(id: string, visibility: ReplayVisibility): Promise<void>
  getParse(id: string): Promise<ReplayParse>
  /** polls until the parse is `done`, `failed` or `expired`, and returns it */
  waitForParse(id: string, options?: WaitOptions): Promise<ReplayParse>
  getData(id: string): Promise<ReplayData>
  getTimeline(id: string): Promise<ReplayTimeline>
  /** where BrawlTome's own art for this match is served, once its file is a match; poll while `queued` */
  getArt(id: string): Promise<ReplayArt>
  /** everything a replay viewer needs in one answer: `parsing`, `drawing`, `ready` or `failed` with a reason */
  getReplay(id: string): Promise<Replay>
  /** polls until the replay is `ready` or `failed`, and returns it */
  waitForReplay(id: string, options?: WaitOptions): Promise<Replay>
}

const finishedStatuses: ReadonlySet<ParseStatus> = new Set(['done', 'failed', 'expired'])

function isFinished(parse: ReplayParse): boolean {
  return finishedStatuses.has(parse.status)
}

// a read shared with other callers carries on for them, so a wait that is cancelled stops waiting on it instead
function untilAborted<T>(read: Promise<T>, signal: AbortSignal): Promise<T> {
  const aborted = new Promise<never>((_, reject) => {
    signal.addEventListener('abort', () => reject(signal.reason), { once: true })
  })

  return Promise.race([read, aborted])
}

function isSettled(replay: Replay): boolean {
  return replay.state === 'ready' || replay.state === 'failed'
}

function toBlob(file: ReplayFile): Blob {
  if (file instanceof Blob) {
    return file
  }

  // a copy, so a view over a shared or larger buffer sends only its own bytes
  return new Blob([new Uint8Array(file)])
}

function parsePath(id: string, suffix = ''): string {
  return `/replay-api/parses/${encodeURIComponent(id)}${suffix}`
}

export function createClient(options: ClientOptions): BrawltomeClient {
  if (!options.key) {
    throw new TypeError('createClient needs your replay-api key as `key`')
  }

  const baseUrl = (options.baseUrl ?? DEFAULT_BASE_URL).replace(/\/+$/, '')
  // looked up on each call, so a runtime that wants fetch called on globalThis gets that
  const fetchFunction: FetchFunction = options.fetch ?? ((url, init) => fetch(url, init))

  async function requestJson<T>(path: string, init: RequestInit = {}): Promise<T> {
    const headers = new Headers(init.headers)

    headers.set('authorization', `Bearer ${options.key}`)
    headers.set('accept', 'application/json')

    const response = await fetchFunction(`${baseUrl}${path}`, { ...init, headers })

    if (!response.ok) {
      throw await readErrorResponse(response)
    }

    return readJson<T>(response)
  }

  const getParse = (id: string) => requestJson<ReplayParse>(parsePath(id))
  const getData = (id: string) => requestJson<ReplayData>(parsePath(id, '/data'))
  const getTimeline = (id: string) => requestJson<ReplayTimeline>(parsePath(id, '/timeline'))
  const getArt = (id: string) => requestJson<ReplayArt>(parsePath(id, '/art'))
  const getReplay = createReplayReader({ getParse, getData, getTimeline, getArt })

  return {
    uploadReplay(file, uploadOptions = {}) {
      const { fileName = 'match.replay', visibility } =
        typeof uploadOptions === 'string' ? { fileName: uploadOptions } : uploadOptions

      const form = new FormData()

      form.append('file', toBlob(file), fileName)

      if (visibility !== undefined) {
        form.append('visibility', visibility)
      }

      return requestJson<ReplayParse>('/replay-api/parses', { method: 'POST', body: form })
    },
    async setVisibility(id, visibility) {
      await requestJson(parsePath(id), {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ visibility }),
      })
    },
    getParse,
    waitForParse(id, waitOptions = {}) {
      const readParse = (signal: AbortSignal) => requestJson<ReplayParse>(parsePath(id), { signal })

      return waitUntilFinished(readParse, isFinished, waitOptions)
    },
    getData,
    getTimeline,
    getArt,
    getReplay,
    waitForReplay: (id, waitOptions = {}) =>
      waitUntilFinished((signal) => untilAborted(getReplay(id), signal), isSettled, waitOptions),
  }
}

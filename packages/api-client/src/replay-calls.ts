import type { Replay } from './replay'
import { createReplayReader } from './replay'
import type { RequestJson } from './request'
import type { ParseStatus, ReplayArt, ReplayData, ReplayParse, ReplayTimeline, ReplayVisibility } from './types'
import type { WaitOptions } from './wait'
import { waitUntilFinished } from './wait'

export type ReplayFile = Blob | Uint8Array | ArrayBuffer

export type UploadOptions = {
  /** `match.replay` when left out */
  fileName?: string
  /** `private` keeps the match off BrawlTome. left out, a new file is `public` and one sent before stays as it was */
  visibility?: ReplayVisibility
}

export type ReplayCalls = {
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

export function createReplayCalls(requestJson: RequestJson): ReplayCalls {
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

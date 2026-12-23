import type { WorkerReport } from './api-client'
import { isSetIndexPath } from './art-files'
import { isRecord, isStringArray } from './json'

// the worker holds no storage keys: every art file goes through the api, which checks it before it reaches the bucket

const REQUEST_TIMEOUT_MS = 30_000
// a result writes the match's art to the bucket before it answers, so it gets longer
const RESULT_TIMEOUT_MS = 120_000
// the waits between tries of a request the api didn't answer or failed with a 5xx
const RETRY_DELAYS_MS: readonly number[] = [2000, 4000, 8000, 16_000]
// as many paths as the api answers in one missing call
const PATHS_PER_CALL = 2000
// the job id names the job's files under the work folder, so it must be nothing but an id
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

// setFormat is the format of the pre-drawn sets the export draws, null when it draws none
export type ArtReport = WorkerReport & { setFormat: number | null }

// a match job draws one match, a warm job a patch's maps and default looks, a predraw job a patch's pre-drawn sets
export type ArtJobKind = 'match' | 'warm' | 'predraw'

const artJobKinds: readonly ArtJobKind[] = ['match', 'warm', 'predraw']

function isArtJobKind(kind: string): kind is ArtJobKind {
  return artJobKinds.some((artJobKind) => artJobKind === kind)
}

export type ClaimedArt = {
  jobId: string
  leaseToken: string
  kind: ArtJobKind
  patch: string
  // the match's line, unzipped; null for a warm or predraw job
  line: Uint8Array | null
  // the patch's set index, for a match job of a patch whose sets are drawn; the match is then drawn from them
  setIndex: string | null
}

export type ArtJob = Pick<ClaimedArt, 'jobId' | 'leaseToken'>

export type ArtMap = { patch: string; mapId: number; path: string }
export type ArtResult = {
  manifest: Record<string, unknown> | null
  maps: ArtMap[]
  artFormat: number
  // the set index a predraw job drew; none for any other job
  setIndex?: string
}
// a match's answer: the pack holds its manifest
export type PackedArtResult = { pack: Uint8Array; maps: ArtMap[]; artFormat: number }
export type ArtFailureCode = 'no-animations' | 'export-failed' | 'worker-error'

// 409: the attempt lost its lease, so nothing more it sends about the job counts
export class LeaseLostError extends Error {}

// the api may have stored the result or not. it is never sent again nor followed by a failure, which could undo it; the
// lease running out settles it
export class ResultUnansweredError extends Error {}

// 422 or 413: the api won't store a file, manifest or pack the export made
export class ArtRefusedError extends Error {}

export type ArtClient = {
  claim(report: ArtReport): Promise<ClaimedArt | null>
  missing(job: ArtJob, paths: string[]): Promise<string[]>
  readFile(job: ArtJob, path: string): Promise<Uint8Array>
  putFile(job: ArtJob, path: string, bytes: Uint8Array): Promise<'stored' | 'held'>
  result(job: ArtJob, result: ArtResult): Promise<void>
  packedResult(job: ArtJob, result: PackedArtResult): Promise<void>
  failure(job: ArtJob, code: ArtFailureCode, message: string): Promise<void>
  renew(job: ArtJob): Promise<boolean>
  wait(job: ArtJob): Promise<void>
}

type RequestInit = {
  method?: string
  lease?: string
  // sent beside bytes, as x-art-result
  result?: unknown
  json?: unknown
  bytes?: Uint8Array
  timeoutMs?: number
  // for a request that must not follow one the api may still be working on. one it failed with a 5xx is sent again
  isSentOnceIfSilent?: boolean
}

export type ArtClientConfig = {
  apiUrl: string
  token: string
  requestTimeoutMs?: number
  resultTimeoutMs?: number
  retryDelaysMs?: readonly number[]
}

export function createArtClient(config: ArtClientConfig): ArtClient {
  const base = `${config.apiUrl.replace(/\/$/, '')}/internal/replays/art`
  const retryDelaysMs = config.retryDelaysMs ?? RETRY_DELAYS_MS

  async function send(path: string, init: RequestInit): Promise<Response> {
    const headers: Record<string, string> = { authorization: `Bearer ${config.token}` }

    if (init.lease) {
      headers['x-art-lease'] = init.lease
    }

    if (init.result !== undefined) {
      headers['x-art-result'] = JSON.stringify(init.result)
    }

    if (init.json !== undefined) {
      headers['content-type'] = 'application/json'
    }

    const response = await fetch(`${base}${path}`, {
      method: init.method ?? 'POST',
      headers,
      body: init.json === undefined ? bodyOf(init.bytes) : JSON.stringify(init.json),
      redirect: 'error',
      signal: AbortSignal.timeout(init.timeoutMs ?? config.requestTimeoutMs ?? REQUEST_TIMEOUT_MS),
    })

    // read here, so an answer that stops halfway counts as none. a 204 may have no body at all
    const body = await response.arrayBuffer()

    return new Response(body.byteLength > 0 ? body : null, { status: response.status, headers: response.headers })
  }

  // asks again when the api gave no answer or a 5xx, waiting longer each time. the last try's answer or error is the
  // caller's. an api that did act on an earlier try answers the next one the same, or 409 once the job has ended
  async function sendUntilAnswered(path: string, init: RequestInit): Promise<Response> {
    for (const delayMs of retryDelaysMs) {
      const response = await send(path, init).catch((error: unknown) => {
        if (init.isSentOnceIfSilent) {
          throw error
        }

        return null
      })

      if (response && response.status < 500) {
        return response
      }

      await Bun.sleep(delayMs)
    }

    return send(path, init)
  }

  async function sendResult(job: ArtJob, path: string, init: RequestInit): Promise<void> {
    const timeoutMs = config.resultTimeoutMs ?? RESULT_TIMEOUT_MS
    const request = { ...init, lease: job.leaseToken, timeoutMs, isSentOnceIfSilent: true }

    const response = await sendUntilAnswered(`/${job.jobId}/${path}`, request).catch((error: unknown) => {
      throw new ResultUnansweredError(`send the art of job ${job.jobId}: no answer: ${String(error)}`)
    })

    await expectOk(response, `send the art of job ${job.jobId}`)
  }

  return {
    claim: async (report) => claimFrom(await send('/claim', { json: report })),

    async missing(job, paths) {
      const missing: string[] = []

      for (let start = 0; start < paths.length; start += PATHS_PER_CALL) {
        const chunk = paths.slice(start, start + PATHS_PER_CALL)
        const request = { lease: job.leaseToken, json: { paths: chunk } }
        const response = await sendUntilAnswered(`/${job.jobId}/missing`, request)

        await expectOk(response, `ask which art files job ${job.jobId} must send`)

        const body: unknown = await response.json()

        if (!isRecord(body) || !isStringArray(body.missing)) {
          throw new Error(`ask which art files job ${job.jobId} must send: the api answered without a missing list`)
        }

        missing.push(...body.missing)
      }

      return missing
    },

    async readFile(job, path) {
      const request = { method: 'GET', lease: job.leaseToken }
      const response = await sendUntilAnswered(`/${job.jobId}/files/${path}`, request)

      await expectOk(response, `read art file ${path} for job ${job.jobId}`)

      return new Uint8Array(await response.arrayBuffer())
    },

    // held: another attempt is uploading the same path (423), so this one sends it again later. the api lets the same
    // lease claim a path twice, and says it exists once an earlier send landed
    async putFile(job, path, bytes) {
      const request = { method: 'PUT', lease: job.leaseToken, bytes }
      const response = await sendUntilAnswered(`/${job.jobId}/files/${path}`, request)

      if (response.status === 423) {
        return 'held'
      }

      await expectOk(response, `send art file ${path} for job ${job.jobId}`)

      return 'stored'
    },

    result: (job, result) => sendResult(job, 'result', { json: result }),

    packedResult: (job, { pack, ...result }) => sendResult(job, 'packed-result', { bytes: pack, result }),

    async failure(job, code, message) {
      const request = { lease: job.leaseToken, json: { code, message } }
      const response = await sendUntilAnswered(`/${job.jobId}/failure`, request)

      // 409: another attempt owns the job now, so this answer no longer matters
      if (!response.ok && response.status !== 409) {
        throw new Error(`send the art failure of job ${job.jobId}: the api answered ${response.status}`)
      }
    },

    // gives the job back for a while, its patch's sets not all drawn; 409 means another attempt owns it, which is as
    // good: either way this attempt is done
    async wait(job) {
      const response = await sendUntilAnswered(`/${job.jobId}/wait`, { lease: job.leaseToken })

      if (!response.ok && response.status !== 409) {
        throw new Error(`put art job ${job.jobId} back to wait for sets: the api answered ${response.status}`)
      }
    },

    // false only once the api says the lease is gone; any other answer is a failed request, not a lost lease
    async renew(job) {
      const response = await send(`/${job.jobId}/renew`, { lease: job.leaseToken })

      if (response.status === 409) {
        return false
      }

      await expectOk(response, `renew art job ${job.jobId}`)

      return true
    },
  }
}

// copied into a plain buffer, which fetch takes as a body
function bodyOf(bytes: Uint8Array | undefined): Uint8Array<ArrayBuffer> | undefined {
  return bytes === undefined ? undefined : new Uint8Array(bytes)
}

async function claimFrom(response: Response): Promise<ClaimedArt | null> {
  if (response.status === 204) {
    return null
  }

  if (!response.ok) {
    throw new Error(`claim an art job: the api answered ${response.status}`)
  }

  const kind = requiredHeader(response, 'x-art-kind')

  if (!isArtJobKind(kind)) {
    throw new Error(`claim an art job: unknown kind ${kind.slice(0, 60)}`)
  }

  const jobId = requiredHeader(response, 'x-art-job')

  if (!UUID.test(jobId)) {
    throw new Error(`claim an art job: x-art-job ${jobId.slice(0, 60)} is not a uuid`)
  }

  // the index is read through the api like any art file, so it must be one
  const setIndex = response.headers.get('x-art-set-index')

  if (setIndex !== null && !isSetIndexPath(setIndex)) {
    throw new Error(`claim an art job: x-art-set-index ${setIndex.slice(0, 60)} is not a set index path`)
  }

  const body = new Uint8Array(await response.arrayBuffer())

  return {
    jobId,
    leaseToken: requiredHeader(response, 'x-art-lease'),
    kind,
    patch: requiredHeader(response, 'x-art-patch'),
    line: kind === 'match' ? Bun.gunzipSync(body) : null,
    setIndex,
  }
}

async function expectOk(response: Response, action: string): Promise<void> {
  if (response.ok) {
    return
  }

  const reason = (await response.text()).slice(0, 300)

  if (response.status === 409) {
    throw new LeaseLostError(`${action}: the job's lease is gone`)
  }

  // 413: too large, and drawing it again would make the same file
  if (response.status === 422 || response.status === 413) {
    throw new ArtRefusedError(`${action}: the api refused it: ${response.status} ${reason}`)
  }

  throw new Error(`${action}: the api answered ${response.status} ${reason}`.trim())
}

function requiredHeader(response: Response, name: string): string {
  const value = response.headers.get(name)

  if (!value) {
    throw new Error(`claim an art job: the answer has no ${name}`)
  }

  return value
}

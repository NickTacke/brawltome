const REQUEST_TIMEOUT_MS = 30_000

export type ClaimedReplay = { jobId: string; leaseToken: string; kind: string; bytes: Uint8Array }

export type FailureCode = 'patch-not-supported' | 'worker-error'

// patches have a process running, libraryPatches are loaded when a replay needs them. artFormat is the art export
// format the worker runs, null when it has no export
export type WorkerReport = { build: string; patches: string[]; libraryPatches: string[]; artFormat: number | null }

export type ApiClient = {
  // busyPatches have replays waiting on the worker, so the api keeps their re-parses back for now
  claim(report: WorkerReport & { busyPatches: string[] }): Promise<ClaimedReplay | null>
  result(jobId: string, leaseToken: string, line: string): Promise<void>
  failure(jobId: string, leaseToken: string, code: FailureCode, message: string): Promise<void>
  // false once the job isn't this claim's any more
  renew(jobId: string, leaseToken: string): Promise<boolean>
  // gives back a job that wasn't started, without it counting as an attempt
  release(jobId: string, leaseToken: string): Promise<void>
}

export function createApiClient(config: { apiUrl: string; token: string }): ApiClient {
  const base = `${config.apiUrl.replace(/\/$/, '')}/internal/replays`

  async function post(path: string, init: { headers?: Record<string, string>; body?: BodyInit }): Promise<Response> {
    return fetch(`${base}${path}`, {
      method: 'POST',
      headers: { authorization: `Bearer ${config.token}`, ...init.headers },
      body: init.body,
      redirect: 'error',
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    })
  }

  return {
    async claim(report) {
      const response = await post('/claim', {
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(report),
      })

      if (response.status === 204) {
        return null
      }

      if (!response.ok) {
        throw new Error(`claim a replay job: the api answered ${response.status}`)
      }

      return {
        jobId: requiredHeader(response, 'x-replay-job'),
        leaseToken: requiredHeader(response, 'x-replay-lease'),
        kind: requiredHeader(response, 'x-replay-kind'),
        bytes: new Uint8Array(await response.arrayBuffer()),
      }
    },

    async result(jobId, leaseToken, line) {
      const body = Bun.gzipSync(new TextEncoder().encode(line))

      const response = await post(`/${jobId}/result`, {
        headers: { 'content-type': 'application/gzip', 'x-replay-lease': leaseToken },
        body,
      })

      // 409: the lease ran out and another attempt owns the job now, so this answer no longer matters
      if (!response.ok && response.status !== 409) {
        throw new Error(`send the result of job ${jobId}: ${response.status}`)
      }
    },

    async failure(jobId, leaseToken, code, message) {
      const response = await post(`/${jobId}/failure`, {
        headers: { 'content-type': 'application/json', 'x-replay-lease': leaseToken },
        body: JSON.stringify({ code, message }),
      })

      if (!response.ok && response.status !== 409) {
        throw new Error(`send the failure of job ${jobId}: ${response.status}`)
      }
    },

    async renew(jobId, leaseToken) {
      const response = await post(`/${jobId}/renew`, { headers: { 'x-replay-lease': leaseToken } })

      if (!response.ok && response.status !== 409) {
        throw new Error(`renew the lease of job ${jobId}: ${response.status}`)
      }

      return response.ok
    },

    async release(jobId, leaseToken) {
      const response = await post(`/${jobId}/release`, { headers: { 'x-replay-lease': leaseToken } })

      if (!response.ok && response.status !== 409) {
        throw new Error(`give back job ${jobId}: ${response.status}`)
      }
    },
  }
}

function requiredHeader(response: Response, name: string): string {
  const value = response.headers.get(name)

  if (!value) {
    throw new Error(`claim a replay job: the answer has no ${name}`)
  }

  return value
}

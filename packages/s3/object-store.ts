import type { ObjectStore } from '@brawltome/replays'

export type S3ObjectStoreOptions = {
  endpoint: string
  bucket: string
  accessKeyId: string
  secretAccessKey: string
  tryTimeoutMs?: number
}

// R2 answers within 2 s. now and then it holds a request for minutes, while the same one sent again is answered at once
const TRY_TIMEOUT_MS = 4000
const TRIES = 2

type StoreRequest = {
  method: 'GET' | 'PUT'
  key: string
  body?: Uint8Array<ArrayBuffer>
  contentType?: string
}

type StoreAnswer = { status: number; body: Uint8Array }

export function createS3ObjectStore(options: S3ObjectStoreOptions): ObjectStore {
  const { tryTimeoutMs = TRY_TIMEOUT_MS, ...s3 } = options
  const client = new Bun.S3Client(s3)

  // through fetch, which signs the same way: Bun.S3Client takes no deadline and waits up to six minutes
  async function sendOnce({ method, key, body, contentType }: StoreRequest): Promise<StoreAnswer> {
    const response = await fetch(`s3://${key}`, {
      method,
      body,
      headers: contentType === undefined ? {} : { 'content-type': contentType },
      s3,
      signal: AbortSignal.timeout(tryTimeoutMs),
    })

    const answer = { status: response.status, body: new Uint8Array(await response.arrayBuffer()) }

    if (answer.status >= 500) {
      throw new Error(`the bucket answered ${answer.status}`)
    }

    return answer
  }

  // a put may be sent twice, as it writes the same bytes again
  async function send(request: StoreRequest): Promise<StoreAnswer> {
    for (let tries = 1; ; tries++) {
      try {
        return await sendOnce(request)
      } catch (error) {
        if (tries === TRIES) {
          const reason = error instanceof Error ? error.message : String(error)

          throw new Error(`${request.method} ${request.key}: ${reason} (${tries} tries)`, { cause: error })
        }
      }
    }
  }

  return {
    async put(key, body, contentType) {
      const request: StoreRequest = { method: 'PUT', key, body: new Uint8Array(body), contentType }

      expectOk(request, await send(request))
    },

    async get(key) {
      const request: StoreRequest = { method: 'GET', key }
      const answer = await send(request)

      if (answer.status === 404) {
        return null
      }

      expectOk(request, answer)

      return answer.body
    },

    // without a deadline: a delete nobody waits for could still land after its key is written again
    async delete(key) {
      await client.delete(key)
    },
  }
}

function expectOk(request: StoreRequest, answer: StoreAnswer): void {
  if (answer.status >= 300) {
    throw new Error(`${request.method} ${request.key}: the bucket answered ${answer.status}`)
  }
}

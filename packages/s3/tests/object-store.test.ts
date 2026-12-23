import { afterAll, beforeEach, describe, expect, test } from 'bun:test'
import { createS3ObjectStore } from '../index'

type StoredObject = {
  body: Uint8Array<ArrayBuffer>
  contentType: string
}

type ReceivedRequest = {
  method: string
  path: string
  authorization: string | null
  contentType: string | null
  body: Uint8Array<ArrayBuffer>
}

// stands in for R2: keeps objects by path, the way a path-style endpoint addresses them (/bucket/key)
function startFakeS3() {
  const objects = new Map<string, StoredObject>()
  const requests: ReceivedRequest[] = []
  // what the next requests get instead of their answer: a status, or nothing for as long as the caller waits
  const troubles: Array<number | 'silence'> = []

  const server = Bun.serve({
    hostname: '127.0.0.1',
    port: 0,
    async fetch(request) {
      const received: ReceivedRequest = {
        method: request.method,
        path: new URL(request.url).pathname,
        authorization: request.headers.get('authorization'),
        contentType: request.headers.get('content-type'),
        body: new Uint8Array(await request.arrayBuffer()),
      }

      requests.push(received)

      const trouble = troubles.shift()

      if (trouble === 'silence') {
        await Bun.sleep(SILENCE_MS)
      }

      if (typeof trouble === 'number') {
        return new Response(null, { status: trouble })
      }

      return answer(objects, received)
    },
  })

  return { server, objects, requests, troubles }
}

function answer(objects: Map<string, StoredObject>, request: ReceivedRequest): Response {
  const stored = objects.get(request.path)

  switch (request.method) {
    case 'PUT': {
      objects.set(request.path, { body: request.body, contentType: request.contentType ?? '' })

      return new Response(null, { headers: { etag: '"fake"' } })
    }

    case 'GET': {
      if (!stored) {
        return new Response(noSuchKey, { status: 404 })
      }

      return new Response(stored.body, { headers: { 'content-type': stored.contentType } })
    }

    case 'DELETE': {
      objects.delete(request.path)

      return new Response(null, { status: 204 })
    }

    default:
      return new Response(null, { status: 405 })
  }
}

const noSuchKey = '<?xml version="1.0" encoding="UTF-8"?><Error><Code>NoSuchKey</Code></Error>'

const accessKeyId = 'test-access-key'
const TRY_TIMEOUT_MS = 50
const SILENCE_MS = 500
const bucket = 'replays-test'

// a SigV4 header for the access key: Credential=<key>/<date>/<region>/s3/aws4_request
const signedByAccessKey = new RegExp(
  `^AWS4-HMAC-SHA256 Credential=${accessKeyId}/\\d{8}/[^/]+/s3/aws4_request, SignedHeaders=[a-z0-9;-]+, Signature=[0-9a-f]{64}$`,
)

describe('s3 object store', () => {
  const fakeS3 = startFakeS3()

  const store = createS3ObjectStore({
    endpoint: fakeS3.server.url.origin,
    bucket,
    accessKeyId,
    secretAccessKey: 'test-secret-key',
    tryTimeoutMs: TRY_TIMEOUT_MS,
  })

  function receivedCalls() {
    return fakeS3.requests.map((request) => `${request.method} ${request.path}`)
  }

  beforeEach(() => {
    fakeS3.objects.clear()
    fakeS3.requests.length = 0
    fakeS3.troubles.length = 0
  })

  afterAll(async () => {
    await fakeS3.server.stop(true)
  })

  test('puts the body at bucket/key with its content type', async () => {
    await store.put('timelines/m/b.json.gz', Uint8Array.of(1, 2, 3), 'application/gzip')

    expect(receivedCalls()).toEqual([`PUT /${bucket}/timelines/m/b.json.gz`])
    expect(fakeS3.requests[0]?.contentType).toBe('application/gzip')
    expect(fakeS3.requests[0]?.body).toEqual(Uint8Array.of(1, 2, 3))
  })

  test('gives back what was put', async () => {
    await store.put('replays/a.replay', Uint8Array.of(4, 5, 6), 'application/octet-stream')
    fakeS3.requests.length = 0

    expect(await store.get('replays/a.replay')).toEqual(Uint8Array.of(4, 5, 6))
    expect(receivedCalls()).toEqual([`GET /${bucket}/replays/a.replay`])
  })

  test('answers null for a key the bucket does not have', async () => {
    expect(await store.get('replays/missing.replay')).toBeNull()
    expect(receivedCalls()).toEqual([`GET /${bucket}/replays/missing.replay`])
  })

  test('deletes a key, and deleting it again is fine', async () => {
    await store.put('replays/c.replay', Uint8Array.of(7), 'application/octet-stream')
    await store.delete('replays/c.replay')
    await store.delete('replays/c.replay')

    expect(await store.get('replays/c.replay')).toBeNull()

    expect(receivedCalls()).toEqual([
      `PUT /${bucket}/replays/c.replay`,
      `DELETE /${bucket}/replays/c.replay`,
      `DELETE /${bucket}/replays/c.replay`,
      `GET /${bucket}/replays/c.replay`,
    ])
  })

  test('signs every request with the access key', async () => {
    await store.put('replays/d.replay', Uint8Array.of(8), 'application/octet-stream')
    await store.get('replays/d.replay')
    await store.get('replays/missing.replay')
    await store.delete('replays/d.replay')

    expect(fakeS3.requests).toHaveLength(4)

    for (const request of fakeS3.requests) {
      expect(request.authorization).toMatch(signedByAccessKey)
    }
  })

  test('a request the bucket leaves without an answer is dropped and sent again', async () => {
    await store.put('art/a.json', Uint8Array.of(1), 'application/json')
    fakeS3.requests.length = 0
    fakeS3.troubles.push('silence')

    const startedMs = performance.now()

    expect(await store.get('art/a.json')).toEqual(Uint8Array.of(1))
    expect(performance.now() - startedMs).toBeLessThan(SILENCE_MS)
    expect(receivedCalls()).toEqual([`GET /${bucket}/art/a.json`, `GET /${bucket}/art/a.json`])
  })

  test('a put the bucket fails with a 5xx is sent again with the same bytes', async () => {
    fakeS3.troubles.push(503)

    await store.put('art/b.json', Uint8Array.of(2, 3), 'application/json')

    expect(fakeS3.requests.map((request) => request.body)).toEqual([Uint8Array.of(2, 3), Uint8Array.of(2, 3)])
    expect(fakeS3.objects.get(`/${bucket}/art/b.json`)?.body).toEqual(Uint8Array.of(2, 3))
  })

  test('a second failure is thrown, with the key and the reason', async () => {
    fakeS3.troubles.push(500, 500)

    await expect(store.get('art/c.json')).rejects.toThrow('GET art/c.json: the bucket answered 500 (2 tries)')

    fakeS3.troubles.push('silence', 'silence')

    await expect(store.get('art/c.json')).rejects.toMatchObject({ cause: { name: 'TimeoutError' } })
    expect(fakeS3.requests).toHaveLength(4)
  })

  test('a request the bucket refuses is thrown at once, never taken for a missing key', async () => {
    fakeS3.troubles.push(403)

    await expect(store.get('art/d.json')).rejects.toThrow('GET art/d.json: the bucket answered 403')

    fakeS3.troubles.push(403)

    await expect(store.put('art/d.json', Uint8Array.of(4), 'application/json')).rejects.toThrow('403')
    expect(fakeS3.requests).toHaveLength(2)
  })

  test('a delete waits for its answer, however long it takes', async () => {
    await store.put('art/e.json', Uint8Array.of(5), 'application/json')
    fakeS3.requests.length = 0
    fakeS3.troubles.push('silence')

    await store.delete('art/e.json')

    expect(receivedCalls()).toEqual([`DELETE /${bucket}/art/e.json`])
    expect(await store.get('art/e.json')).toBeNull()
  })
})

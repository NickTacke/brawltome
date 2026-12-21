import { afterAll, beforeEach, describe, expect, test } from 'bun:test'
import { createS3ObjectStore } from '../object-store'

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

      return answer(objects, received)
    },
  })

  return { server, objects, requests }
}

function answer(objects: Map<string, StoredObject>, request: ReceivedRequest): Response {
  const stored = objects.get(request.path)

  switch (request.method) {
    case 'PUT': {
      objects.set(request.path, { body: request.body, contentType: request.contentType ?? '' })

      return new Response(null, { headers: { etag: '"fake"' } })
    }

    case 'HEAD':
    case 'GET': {
      if (!stored) {
        return new Response(request.method === 'GET' ? noSuchKey : null, { status: 404 })
      }

      const headers = { 'content-type': stored.contentType, 'content-length': String(stored.body.byteLength) }

      return new Response(request.method === 'GET' ? stored.body : null, { headers })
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
  })

  function receivedCalls() {
    return fakeS3.requests.map((request) => `${request.method} ${request.path}`)
  }

  beforeEach(() => {
    fakeS3.objects.clear()
    fakeS3.requests.length = 0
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
    expect(receivedCalls()).toEqual([`HEAD /${bucket}/replays/a.replay`, `GET /${bucket}/replays/a.replay`])
  })

  test('answers null for a key the bucket does not have', async () => {
    expect(await store.get('replays/missing.replay')).toBeNull()
    expect(receivedCalls()).toEqual([`HEAD /${bucket}/replays/missing.replay`])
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
      `HEAD /${bucket}/replays/c.replay`,
    ])
  })

  test('signs every request with the access key', async () => {
    await store.put('replays/d.replay', Uint8Array.of(8), 'application/octet-stream')
    await store.get('replays/d.replay')
    await store.get('replays/missing.replay')
    await store.delete('replays/d.replay')

    expect(fakeS3.requests).toHaveLength(5)

    for (const request of fakeS3.requests) {
      expect(request.authorization).toMatch(signedByAccessKey)
    }
  })
})

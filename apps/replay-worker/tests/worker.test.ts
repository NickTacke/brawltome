import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'bun:test'
import { randomUUID } from 'node:crypto'
import { mkdirSync, mkdtempSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createApiClient } from '../src/api-client'
import { OlderReplays } from '../src/older-replays'
import { ProcessPool } from '../src/process-pool'
import { runOnce } from '../src/worker'

const token = 'replay-worker-token-for-tests-32-bytes-long'
const leaseToken = '9d3c1f0e-0a51-4f6c-9a43-5d1e2f3a4b5c'

type Received = {
  results: string[]
  failures: Array<{ code: string; message: string }>
  renewals: number
  releases: number
  authorizations: string[]
  claims: unknown[]
}

describe('the replay worker', () => {
  let root: string
  let pool: ProcessPool
  let server: ReturnType<typeof Bun.serve>
  let nextReplay: string | null
  let nextJob: string | null
  let isLeaseLost: boolean
  let received: Received

  beforeAll(async () => {
    root = mkdtempSync(join(tmpdir(), 'replay-worker-loop-'))
    mkdirSync(join(root, 'games', '11.00'), { recursive: true })
    mkdirSync(join(root, 'games', '10.09'), { recursive: true })
    mkdirSync(join(root, 'work'))

    pool = await ProcessPool.start({
      command: ['bun', join(import.meta.dir, 'fake-bhnative.ts')],
      gameRoot: join(root, 'games'),
      newestProcesses: 1,
      libraryPath: join(root, 'games', 'library.json'),
      olderProcesses: 1,
      build: 'dev-test',
      replayTimeoutMs: 5000,
      restartDelayMs: 100,
    })

    // the api's worker routes, as far as the worker sees them
    server = Bun.serve({
      port: 0,
      async fetch(request) {
        const path = new URL(request.url).pathname

        received.authorizations.push(request.headers.get('authorization') ?? '')

        if (path.endsWith('/claim')) {
          received.claims.push(await request.json())

          if (nextReplay === null) {
            return new Response(null, { status: 204 })
          }

          const body = new TextEncoder().encode(nextReplay)

          nextReplay = null

          return new Response(body, {
            headers: {
              'x-replay-job': nextJob ?? randomUUID(),
              'x-replay-lease': leaseToken,
              'x-replay-kind': 'parse',
              'x-replay-digest': 'sha256:x',
            },
          })
        }

        if (path.endsWith('/result')) {
          received.results.push(new TextDecoder().decode(Bun.gunzipSync(new Uint8Array(await request.arrayBuffer()))))
        }

        if (path.endsWith('/failure')) {
          received.failures.push((await request.json()) as Received['failures'][number])
        }

        if (path.endsWith('/release')) {
          received.releases += 1
        }

        if (path.endsWith('/renew')) {
          received.renewals += 1

          return new Response(null, { status: isLeaseLost ? 409 : 204 })
        }

        return new Response(null, { status: 204 })
      },
    })
  })

  afterAll(async () => {
    await server?.stop(true)
    pool?.close()
    rmSync(root, { recursive: true, force: true })
  })

  beforeEach(() => {
    nextReplay = null
    nextJob = null
    isLeaseLost = false
    received = { results: [], failures: [], renewals: 0, releases: 0, authorizations: [], claims: [] }
  })

  function deps(renewEveryMs = 60_000, olderReplays = new OlderReplays(1)) {
    return {
      olderReplays,
      api: createApiClient({ apiUrl: `http://localhost:${server.port}`, token }),
      pool,
      workDir: join(root, 'work'),
      renewEveryMs,
      artFormat: 3,
    }
  }

  test('posts the gzipped line of a replay it played', async () => {
    nextReplay = 'ok'

    expect(await runOnce(deps())).toBe('done')
    expect(received.results).toHaveLength(1)

    expect(JSON.parse(received.results[0])).toMatchObject({
      replay: expect.stringMatching(/^[0-9a-f-]{73}\.replay$/),
      exit: 0,
    })

    expect(received.authorizations.every((value) => value === `Bearer ${token}`)).toBe(true)
  })

  test('claims with its build, its patches and the art format it exports', async () => {
    await runOnce(deps())

    expect(received.claims).toEqual([
      { build: 'dev-test', patches: ['11.00', '10.09'], libraryPatches: [], busyPatches: [], artFormat: 3 },
    ])
  })

  test('names the older patches as busy while a replay of one waits', async () => {
    const olderReplays = new OlderReplays(1)

    for (let count = 0; count < 3; count++) {
      nextReplay = 'old-slow'
      await runOnce(deps(60_000, olderReplays))
    }

    // the first plays at once, so the second claim after it is the first with one waiting
    expect(received.claims).toEqual([
      expect.objectContaining({ busyPatches: [] }),
      expect.objectContaining({ busyPatches: [] }),
      expect.objectContaining({ busyPatches: ['10.09'] }),
    ])

    await olderReplays.stop()
  })

  test('posts patch-not-supported as a failure', async () => {
    const olderReplays = new OlderReplays(1)

    nextReplay = 'ancient'

    await runOnce(deps(60_000, olderReplays))
    await olderReplays.stop()

    expect(received.results).toEqual([])
    expect(received.failures).toEqual([expect.objectContaining({ code: 'patch-not-supported' })])
  })

  test('a new replay doesn’t wait for the older ones claimed before it', async () => {
    const olderReplays = new OlderReplays(1)

    for (let count = 0; count < 3; count++) {
      nextReplay = 'old-slow'
      await runOnce(deps(60_000, olderReplays))
    }

    nextReplay = 'ok'
    await runOnce(deps(60_000, olderReplays))

    expect(received.results.map((line) => JSON.parse(line).patch)).toEqual(['11.00'])
    await olderReplays.stop()
  })

  test('stopping answers the older replay that plays and gives back those that wait', async () => {
    const olderReplays = new OlderReplays(1)

    for (let count = 0; count < 3; count++) {
      nextReplay = 'old-slow'
      await runOnce(deps(60_000, olderReplays))
    }

    await olderReplays.stop()

    expect(received.results.map((line) => JSON.parse(line).patch)).toEqual(['10.09'])
    expect(received.releases).toBe(2)
    expect(received.failures).toEqual([])
    expect(readdirSync(join(root, 'work'))).toEqual([])
  })

  test('a waiting replay whose job went to another claim is dropped', async () => {
    const olderReplays = new OlderReplays(1)

    for (let count = 0; count < 2; count++) {
      nextReplay = 'old-slow'
      await runOnce(deps(100, olderReplays))
    }

    isLeaseLost = true
    await Bun.sleep(1000)
    await olderReplays.stop()

    expect(received.results).toHaveLength(1)
    expect(received.releases).toBe(0)
    expect(readdirSync(join(root, 'work'))).toEqual([])
  })

  test('a job claimed again while its first replay still waits keeps its own file', async () => {
    const olderReplays = new OlderReplays(1)

    nextJob = randomUUID()

    for (const replay of ['old-slow', 'old']) {
      nextReplay = replay
      await runOnce(deps(60_000, olderReplays))
    }

    while (received.results.length + received.failures.length < 2) {
      await Bun.sleep(20)
    }

    expect(received.results.map((line) => JSON.parse(line).exit)).toEqual([0, 0])
    await olderReplays.stop()
  })

  test('renews the lease while a slow replay plays', async () => {
    nextReplay = 'slow'

    await runOnce(deps(200))

    expect(received.renewals).toBeGreaterThanOrEqual(2)
  })

  test('is idle when there is no job, and leaves no files behind', async () => {
    expect(await runOnce(deps())).toBe('idle')
    expect(readdirSync(join(root, 'work'))).toEqual([])
  })

  test('claims nothing while its bh-native processes are down', async () => {
    nextReplay = 'ok'

    const downPool = {
      isReady: () => false,
      report: () => pool.report(),
      playOnNewest: () => pool.playOnNewest(''),
    } as unknown as ProcessPool

    expect(await runOnce({ ...deps(), pool: downPool })).toBe('idle')
    expect(received.authorizations).toEqual([])
  })
})

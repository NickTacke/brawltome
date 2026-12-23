import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, spyOn, test } from 'bun:test'
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { ArtClient, ArtClientConfig } from '../src/art-client'
import { createArtClient } from '../src/art-client'
import type { Exporter, StartedRender } from '../src/art-export'
import { createExporter } from '../src/art-export'
import type { ArtRunnerDeps } from '../src/art-runner'
import { ArtRunner } from '../src/art-runner'
import {
  fakeCutGroup,
  fakeDrawnAhead,
  fakeEffect,
  fakeGameFile,
  fakeGroups,
  fakeMap,
  fakeMapId,
  fakeMatchSets,
  fakeMerge,
  fakePack,
  fakeSetIndex,
  fakeSetSheets,
  fakeSets,
  fakeSheet,
  longWarmSkip,
  warmGroup,
  warmMaps,
  warningBeforeFailure,
} from './fake-export'

const token = 'replay-worker-token-for-tests-32-bytes-long'
const jobId = '1b2f7508-8e9c-4b1a-950f-d60fabe27176'
const matchJobId = '7c2f1a90-3d4e-4b5f-8a6b-1c2d3e4f5a6b'
const leaseToken = '9d3c1f0e-0a51-4f6c-9a43-5d1e2f3a4b5c'
const matchId = '4a6d0c55-2b0e-4f7e-9d1a-3c5b7e9f1a2b'
const fakeExport = ['bun', join(import.meta.dir, 'fake-export.ts')]

type NextJob =
  | { kind: 'match'; fake: string; setIndex?: string }
  | { kind: 'warm'; patch?: string }
  | { kind: 'predraw'; patch?: string }

type Received = {
  calls: string[]
  // each export run's arguments after the command
  exports: string[][]
  // the paths each command's --have listed
  haves: Map<string, string[]>
  claims: unknown[]
  puts: string[]
  // the most art files on their way at one time, sent and read
  mostSends: number
  mostReads: number
  // how many files the bucket held when each upload came in
  storedBefore: Map<string, number>
  // the paths of each missing request
  asked: string[][]
  // packed: the files a match's pack holds beside its manifest
  results: Array<{ manifest: unknown; maps: unknown[]; artFormat: number; setIndex?: string; packed?: string[] }>
  failures: Array<{ code: string; message: string }>
  renewals: number
  authorizations: string[]
}

describe('the art runner', () => {
  let root: string
  let server: ReturnType<typeof Bun.serve>
  let nextJob: NextJob | null
  // the art bucket, as the api's missing and files routes see it
  let bucket: Map<string, Uint8Array>
  let received: Received
  // paths a lying api adds to every missing answer
  let extraMissing: string[]
  // the job id a claim answers with
  let claimedJobId: string
  // whether renew answers that the lease is gone once the render started; a slow runner may still be planning when the
  // first renew comes
  let isLeaseGoneInRender: boolean
  // how many more times an upload of each path answers that another attempt holds it
  let heldUploads: Map<string, number>
  // how many more times an upload of each path fails: 'stall' answers after the client gave up, 'error' answers 503
  let failedUploads: Map<string, { kind: 'stall' | 'error'; count: number }>
  // how many more times the api fails each action: 'stall' answers after the client gave up, 'half' stops after the
  // answer's first byte, any other with that status
  let troubles: Map<string, { kind: 'stall' | 'half' | number; count: number }>
  // uploads the api answers but the bucket never gets
  let lostUploads: Set<string>
  // how long the api takes to answer a result
  let resultDelayMs: number
  let isPackTooLarge: boolean
  // how long the api takes to read or store an art file
  let transferDelayMs: number
  // art files on their way right now
  let sending = 0
  let reading = 0
  // what the runner logged as a warning
  let warned: ReturnType<typeof spyOn<Console, 'warn'>>

  beforeAll(() => {
    root = mkdtempSync(join(tmpdir(), 'replay-worker-art-'))
    mkdirSync(join(root, 'games', '11.00'), { recursive: true })
    // the game file a set index of 11.00 is named from
    writeFileSync(join(root, 'games', '11.00', 'BrawlhallaAir.swf'), fakeGameFile)
    // the fake export's warm never ends for this patch
    mkdirSync(join(root, 'games', '11.01'), { recursive: true })
    // and its warm --list names a path outside the store for this one
    mkdirSync(join(root, 'games', '11.02'), { recursive: true })
    // and its warm leaves a level out for this one
    mkdirSync(join(root, 'games', '11.03'), { recursive: true })
    // and with a very long reason for this one
    mkdirSync(join(root, 'games', '11.04'), { recursive: true })
    mkdirSync(join(root, 'work'))

    server = Bun.serve({ port: 0, fetch: (request) => answer(request) })
  })

  afterAll(async () => {
    await server?.stop(true)
    rmSync(root, { recursive: true, force: true })
  })

  beforeEach(() => {
    nextJob = null
    extraMissing = []
    claimedJobId = jobId
    isLeaseGoneInRender = false
    heldUploads = new Map()
    failedUploads = new Map()
    troubles = new Map()
    lostUploads = new Set()
    resultDelayMs = 0
    isPackTooLarge = false
    transferDelayMs = 0
    sending = 0
    reading = 0
    bucket = new Map()

    received = {
      calls: [],
      exports: [],
      haves: new Map(),
      claims: [],
      puts: [],
      mostSends: 0,
      mostReads: 0,
      storedBefore: new Map(),
      asked: [],
      results: [],
      failures: [],
      renewals: 0,
      authorizations: [],
    }

    warned = spyOn(console, 'warn').mockImplementation(() => undefined)
  })

  afterEach(() => {
    warned.mockRestore()
  })

  function warnings(): string[] {
    return warned.mock.calls.map((call) => String(call[0]))
  }

  // the api's art routes, as far as the worker sees them
  async function answer(request: Request): Promise<Response> {
    const path = new URL(request.url).pathname.replace(`/internal/replays/art/`, '')
    const [first, action, ...rest] = path.split('/')

    received.authorizations.push(request.headers.get('authorization') ?? '')

    if (first === 'claim') {
      return claimed(await request.json())
    }

    expect([jobId, matchJobId]).toContain(first ?? '')
    expect(request.headers.get('x-art-lease')).toBe(leaseToken)

    const trouble = troubles.get(`${request.method} ${action}`)

    if (trouble && trouble.count > 0) {
      trouble.count -= 1
      received.calls.push(`failed ${action}`)

      if (typeof trouble.kind === 'number') {
        return new Response('upstream failed', { status: trouble.kind })
      }

      if (trouble.kind === 'half') {
        return new Response(new ReadableStream({ start: (controller) => controller.enqueue(Uint8Array.of(123)) }))
      }

      await Bun.sleep(500)

      return new Response(null, { status: 503 })
    }

    if (action === 'missing') {
      return missing(await request.json())
    }

    if (action === 'files' && request.method === 'GET') {
      return fileOf(rest.join('/'))
    }

    if (action === 'files') {
      const bytes = new Uint8Array(await request.arrayBuffer())

      sending += 1
      received.mostSends = Math.max(received.mostSends, sending)

      try {
        return await stored(rest.join('/'), bytes)
      } finally {
        sending -= 1
      }
    }

    // an answer the worker stopped waiting for can outlast its test, and must not end up in the next one's record
    const testReceived = received

    if (action === 'result') {
      received.results.push(await request.json())
      await Bun.sleep(resultDelayMs)
    }

    if (action === 'packed-result') {
      const result = JSON.parse(request.headers.get('x-art-result') ?? '')

      received.results.push({ ...result, ...packOf(new Uint8Array(await request.arrayBuffer())) })
      await Bun.sleep(resultDelayMs)
    }

    if (action === 'packed-result' && isPackTooLarge) {
      return new Response(null, { status: 413 })
    }

    if (action === 'failure') {
      received.failures.push(await request.json())
    }

    if (action === 'renew') {
      received.renewals += 1
    }

    testReceived.calls.push(action ?? '')

    if (action === 'renew' && isLeaseGoneInRender && received.calls.includes('render')) {
      return new Response(null, { status: 409 })
    }

    return new Response(null, { status: 204 })
  }

  // the layout the api reads: a length, an index of that length, then each file gzipped
  function packOf(bytes: Uint8Array): { manifest: unknown; packed: string[] } {
    const indexEnd = 4 + new DataView(bytes.buffer).getUint32(0)

    const index = JSON.parse(new TextDecoder().decode(bytes.subarray(4, indexEnd))) as {
      files: Array<[string, number]>
    }

    const files = new Map<string, Uint8Array>()
    let offset = indexEnd

    for (const [path, byteLength] of index.files) {
      files.set(path, Bun.gunzipSync(bytes.slice(offset, offset + byteLength)))
      offset += byteLength
    }

    expect(offset).toBe(bytes.byteLength)
    expect(files.get(fakePack().path)).toEqual(new Uint8Array(fakePack().bytes))

    const manifest = JSON.parse(new TextDecoder().decode(files.get('manifest.json')))

    return { manifest, packed: [...files.keys()].filter((path) => path !== 'manifest.json') }
  }

  function claimed(report: unknown): Response {
    received.calls.push('claim')
    received.claims.push(report)

    if (!nextJob) {
      return new Response(null, { status: 204 })
    }

    const job = nextJob

    const headers: Record<string, string> = {
      'x-art-job': claimedJobId,
      'x-art-lease': leaseToken,
      'x-art-kind': job.kind,
      'x-art-patch': job.kind === 'match' ? '11.00' : (job.patch ?? '11.00'),
    }

    nextJob = null

    if (job.kind !== 'match') {
      return new Response(null, { headers })
    }

    const line = Bun.gzipSync(new TextEncoder().encode(`${JSON.stringify({ fake: job.fake })}\n`))

    if (job.setIndex) {
      headers['x-art-set-index'] = job.setIndex
    }

    return new Response(line, { headers: { ...headers, 'x-art-match': matchId } })
  }

  function missing(body: { paths: string[] }): Response {
    received.calls.push('missing')
    received.asked.push(body.paths)

    return Response.json({ missing: [...body.paths.filter((path) => !bucket.has(path)), ...extraMissing] })
  }

  async function fileOf(path: string): Promise<Response> {
    received.calls.push(`get ${path}`)
    reading += 1
    received.mostReads = Math.max(received.mostReads, reading)
    await Bun.sleep(transferDelayMs)
    reading -= 1

    const bytes = bucket.get(path)

    return bytes ? new Response(new Uint8Array(bytes)) : new Response(null, { status: 404 })
  }

  async function stored(path: string, bytes: Uint8Array): Promise<Response> {
    received.calls.push('put')
    received.puts.push(path)
    received.storedBefore.set(path, bucket.size)

    if (path.startsWith('art/') && sheetsNamedIn(bytes).some((sheet) => !bucket.has(sheet))) {
      return new Response('names a sheet that is not stored', { status: 422 })
    }

    // a stalled upload can outlast its test too, and must not store its file in the next one's bucket
    const testBucket = bucket

    await Bun.sleep(transferDelayMs)

    const failed = failedUploads.get(path)

    if (failed && failed.count > 0) {
      failed.count -= 1

      if (failed.kind === 'error') {
        return new Response('upstream failed', { status: 503 })
      }

      await Bun.sleep(500)
    }

    const held = heldUploads.get(path) ?? 0

    if (held > 0) {
      heldUploads.set(path, held - 1)

      return new Response(null, { status: 423, headers: { 'retry-after': '5' } })
    }

    if (!lostUploads.has(path)) {
      testBucket.set(path, bytes)
    }

    return new Response(null, { status: 204 })
  }

  // the api refuses an art group whose sheets it doesn't hold
  function sheetsNamedIn(bytes: Uint8Array): string[] {
    return new TextDecoder().decode(bytes).match(/sheets\/[0-9a-f]+\.webp/g) ?? []
  }

  // the export, its calls noted in order with the api's
  function recorded(exporter: Exporter): Exporter {
    return {
      run: (args, options) => {
        received.calls.push(commandOf(args))
        received.exports.push(args)
        received.haves.set(commandOf(args), haveOf(args))

        return exporter.run(args, options)
      },
      startRender: (args, options) => {
        received.calls.push('plan')
        received.exports.push(args)

        const started = exporter.startRender(args, options)

        return {
          ...started,
          render: () => {
            received.calls.push('render')
            received.haves.set('render', haveOf(args))

            return started.render()
          },
        }
      },
    }
  }

  // the paths in a call's --have file, which the runner deletes with the job
  function haveOf(args: string[]): string[] {
    const haveFile = args[args.indexOf('--have') + 1]

    if (!args.includes('--have') || !haveFile) {
      return []
    }

    return readFileSync(haveFile, 'utf8').split('\n').filter(Boolean)
  }

  function commandOf(args: string[]): string {
    if (args[0] === 'predraw') {
      return `predraw ${args[1]}`
    }

    return args[0] === 'warm' && args.includes('--list') ? 'warm --list' : (args[0] ?? '')
  }

  function argsOf(command: string): string[] {
    return received.exports.find((args) => commandOf(args) === command) ?? []
  }

  function artClient(overrides: Partial<ArtClientConfig> = {}): ArtClient {
    return createArtClient({
      apiUrl: `http://localhost:${server.port}`,
      token,
      retryDelaysMs: [10, 10, 10, 10],
      ...overrides,
    })
  }

  function runner(overrides: Partial<ArtRunnerDeps> = {}): ArtRunner {
    const exporter = createExporter({ command: fakeExport })

    return new ArtRunner({
      art: artClient(),
      pool: {
        report: () => ({ build: 'dev-test', patches: ['11.00'], libraryPatches: [] }),
      },
      exporter: recorded(exporter),
      gameRoot: join(root, 'games'),
      workDir: join(root, 'work'),
      artFormat: 3,
      setFormat: null,
      renewEveryMs: 60_000,
      exportTimeoutMs: 10_000,
      warmTimeoutMs: 10_000,
      predrawTimeoutMs: 10_000,
      predrawParts: 1,
      isPredrawChecked: false,
      uploadRetryDelaysMs: [10, 10, 10, 10],
      transfersAtOnce: 4,
      cacheBytes: 1_000_000,
      ...overrides,
    })
  }

  function storedJson(path: string, value: unknown): void {
    bucket.set(path, new TextEncoder().encode(JSON.stringify(value)))
  }

  test('exports a match: it plans, asks, renders only what is missing, sends it, then its pack', async () => {
    const [presentGroup, newGroup] = fakeGroups as [string, string]

    storedJson(presentGroup, { sheets: [] })

    nextJob = { kind: 'match', fake: 'ok' }

    expect(await runner().runOnce()).toBe('done')

    expect(received.calls).toEqual([
      'claim',
      'plan',
      'missing',
      `get ${presentGroup}`,
      'render',
      'missing',
      ...received.puts.map(() => 'put'),
      'packed-result',
    ])

    const expectedPuts = [newGroup, fakeSheet(newGroup).path, fakeMap, fakeSheet(fakeMap).path]

    expect(received.puts.sort()).toEqual(expectedPuts.sort())

    expect(received.results).toEqual([
      {
        manifest: { format: 3, map: { layout: fakeMap }, art: fakeGroups },
        maps: [{ patch: '11.00', mapId: fakeMapId, path: fakeMap }],
        artFormat: 3,
        packed: [fakePack().path],
      },
    ])

    expect(received.claims).toEqual([
      { build: 'dev-test', patches: ['11.00'], libraryPatches: [], artFormat: 3, setFormat: null },
    ])

    expect(received.authorizations.every((value) => value === `Bearer ${token}`)).toBe(true)
    expect(argsOf('plan')).not.toContain('--sets')
    expect(argsOf('render')).not.toContain('--sets')
  })

  // the api refuses a map file whose sheets it doesn't hold yet
  test('sends the files that name others after them: sheets, then art groups, then map files', async () => {
    nextJob = { kind: 'match', fake: 'ok' }

    await runner().runOnce()

    const folders = received.puts.map((path) => path.slice(0, path.indexOf('/')))

    expect(folders.slice(0, 3)).toEqual(['sheets', 'sheets', 'sheets'])
    expect(folders.slice(3)).toEqual(['art', 'art', 'maps'])
  })

  test('sends several files at once, and none before the ones it names are stored', async () => {
    transferDelayMs = 40
    nextJob = { kind: 'match', fake: 'ok' }

    await runner({ transfersAtOnce: 3 }).runOnce()

    // three sheets, then two art groups, then the map file: a file starts once the round before has ended
    expect(received.mostSends).toBe(3)
    expect(received.storedBefore.get(fakeMap)).toBe(5)
    expect(fakeGroups.map((path) => received.storedBefore.get(path))).toEqual([3, 3])
    expect(received.results).toHaveLength(1)
  })

  test('the next match reads no file again', async () => {
    storedJson(fakeGroups[0] ?? '', { sheets: [] })

    const twice = runner()

    for (const _ of [1, 2]) {
      nextJob = { kind: 'match', fake: 'ok' }
      await twice.runOnce()
    }

    const reads = received.calls.filter((call) => call.startsWith('get '))

    // the first match reads the group that was there, the second the ones the first one sent
    expect(reads).toHaveLength(new Set(reads).size)
    expect(received.results).toHaveLength(2)
  })

  test('a file that was deleted and drawn again is read again', async () => {
    const [group] = fakeGroups as [string, string]
    const again = runner()

    async function drawMatch(): Promise<void> {
      nextJob = { kind: 'match', fake: 'ok' }
      await again.runOnce()
    }

    storedJson(group, { sheets: [] })
    await drawMatch()
    bucket.delete(group)
    await drawMatch()
    await drawMatch()

    expect(received.puts).toContain(group)
    expect(received.calls.filter((call) => call === `get ${group}`)).toHaveLength(2)
  })

  test('reads several files at once', async () => {
    for (const path of fakeGroups) {
      storedJson(path, { sheets: [] })
    }

    transferDelayMs = 40
    nextJob = { kind: 'match', fake: 'ok' }

    await runner({ transfersAtOnce: 2 }).runOnce()

    expect(received.mostReads).toBe(2)
    expect(received.results).toHaveLength(1)
  })

  test('only files the art bucket lacks are sent', async () => {
    const sharedSheet = fakeSheet(fakeMap)

    // the map's sheet came with another match; the map file itself didn't
    bucket.set(sharedSheet.path, sharedSheet.bytes)
    nextJob = { kind: 'match', fake: 'ok' }

    await runner().runOnce()

    expect(received.puts).not.toContain(sharedSheet.path)
    expect(received.puts).toContain(fakeMap)
    expect(received.results).toHaveLength(1)
  })

  test('a file the api says is missing is only sent when the export wrote it', async () => {
    extraMissing = ['../../../etc/hosts', `art/${'e'.repeat(32)}.json`]
    nextJob = { kind: 'match', fake: 'ok' }

    await runner().runOnce()

    expect(received.puts).not.toContain('../../../etc/hosts')
    expect(received.puts).not.toContain(`art/${'e'.repeat(32)}.json`)
    expect(received.results).toHaveLength(1)
  })

  test('a plan naming a path outside the store layout fails the job before anything is read or written', async () => {
    nextJob = { kind: 'match', fake: 'bad-plan' }

    await runner().runOnce()

    expect(received.calls).toEqual(['claim', 'plan', 'failure'])
    expect(received.failures).toEqual([{ code: 'export-failed', message: expect.stringContaining('../') }])
  })

  test('a warm list naming a path outside the store layout fails the job', async () => {
    nextJob = { kind: 'warm', patch: '11.02' }

    await runner().runOnce()

    expect(received.calls).toEqual(['claim', 'warm --list', 'failure'])
    expect(received.failures).toEqual([{ code: 'export-failed', message: expect.stringContaining('../') }])
  })

  test('a claim whose job id is not a uuid is refused before any file is named after it', async () => {
    claimedJobId = '../escape'
    nextJob = { kind: 'match', fake: 'ok' }

    await expect(runner().runOnce()).rejects.toThrow('x-art-job')
    expect(received.calls).toEqual(['claim'])
  })

  test('a file another attempt is uploading is sent again until it is stored, then the manifest', async () => {
    heldUploads.set(fakeMap, 2)
    nextJob = { kind: 'match', fake: 'ok' }

    await runner().runOnce()

    expect(received.puts.filter((path) => path === fakeMap)).toHaveLength(3)
    expect(bucket.has(fakeMap)).toBe(true)
    expect(received.results).toHaveLength(1)
    expect(received.failures).toEqual([])
  })

  test('a file still held by another attempt after the last try fails the job with worker-error, unanswered', async () => {
    heldUploads.set(fakeMap, 100)
    nextJob = { kind: 'match', fake: 'ok' }

    await runner().runOnce()

    expect(received.puts.filter((path) => path === fakeMap)).toHaveLength(5)
    expect(received.results).toEqual([])
    expect(received.failures).toEqual([{ code: 'worker-error', message: expect.stringContaining(fakeMap) }])
  })

  test('an upload that gets no answer in time is sent again, and the job still completes', async () => {
    failedUploads.set(fakeMap, { kind: 'stall', count: 2 })
    nextJob = { kind: 'match', fake: 'ok' }

    const art = artClient({ requestTimeoutMs: 100 })

    await runner({ art }).runOnce()

    expect(received.puts.filter((path) => path === fakeMap)).toHaveLength(3)
    expect(bucket.has(fakeMap)).toBe(true)
    expect(received.results).toHaveLength(1)
    expect(received.failures).toEqual([])
  })

  test('an upload the api fails with a 5xx is sent again, and the job still completes', async () => {
    failedUploads.set(fakeMap, { kind: 'error', count: 3 })
    nextJob = { kind: 'match', fake: 'ok' }

    await runner().runOnce()

    expect(received.puts.filter((path) => path === fakeMap)).toHaveLength(4)
    expect(received.results).toHaveLength(1)
    expect(received.failures).toEqual([])
  })

  test('an upload that never gets an answer fails the job with worker-error after the last try', async () => {
    failedUploads.set(fakeMap, { kind: 'error', count: 100 })
    nextJob = { kind: 'match', fake: 'ok' }

    await runner().runOnce()

    expect(received.puts.filter((path) => path === fakeMap)).toHaveLength(5)
    expect(received.results).toEqual([])
    expect(received.failures).toEqual([{ code: 'worker-error', message: expect.stringContaining('503') }])
  })

  test.each([
    ['POST missing', 503],
    ['POST missing', 'stall'],
    ['GET files', 502],
    ['GET files', 'stall'],
    ['GET files', 'half'],
    ['POST missing', 'half'],
    ['POST packed-result', 500],
  ] as const)('%s is asked again after the api failed it with %s, and the job completes', async (request, kind) => {
    const [presentGroup] = fakeGroups as [string, string]

    storedJson(presentGroup, { sheets: [] })
    troubles.set(request, { kind, count: 2 })
    nextJob = { kind: 'match', fake: 'ok' }

    await runner({ art: artClient({ requestTimeoutMs: 100 }) }).runOnce()

    expect(received.calls.filter((call) => call.startsWith('failed '))).toHaveLength(2)
    expect(received.results).toHaveLength(1)
    expect(received.failures).toEqual([])
  })

  test('a file the api can never read fails the job with worker-error, and the failure is sent until it lands', async () => {
    const [presentGroup] = fakeGroups as [string, string]

    storedJson(presentGroup, { sheets: [] })
    troubles.set('GET files', { kind: 503, count: 100 })
    troubles.set('POST failure', { kind: 503, count: 2 })
    nextJob = { kind: 'match', fake: 'ok' }

    await runner().runOnce()

    expect(received.calls.filter((call) => call === 'failed files')).toHaveLength(5)
    expect(received.failures).toEqual([{ code: 'worker-error', message: expect.stringContaining('503') }])
  })

  test('a result that gets no answer in time is sent once, and no failure follows it', async () => {
    resultDelayMs = 3000
    nextJob = { kind: 'match', fake: 'ok' }

    const art = artClient({ resultTimeoutMs: 200 })
    const startedMs = Date.now()

    await runner({ art }).runOnce()

    expect(Date.now() - startedMs).toBeLessThan(2500)
    expect(received.results).toHaveLength(1)
    expect(received.failures).toEqual([])
  })

  test('a line without animations reports no-animations and renders nothing', async () => {
    nextJob = { kind: 'match', fake: 'no-animations' }

    await runner().runOnce()

    expect(received.calls).toEqual(['claim', 'plan', 'failure'])

    // the fake warns before it exits, and a step that fails logs no warning: its stderr is the failure's message
    expect(received.failures).toEqual([
      { code: 'no-animations', message: `${warningBeforeFailure}\nno animations in the line` },
    ])

    expect(warnings()).toEqual([])
  })

  test('a failed render reports export-failed', async () => {
    nextJob = { kind: 'match', fake: 'crash-render' }

    await runner().runOnce()

    expect(received.calls.slice(-2)).toEqual(['render', 'failure'])
    expect(received.failures).toEqual([{ code: 'export-failed', message: expect.stringContaining('boom') }])
    expect(warnings()).toEqual([])
  })

  test('a plan past its timeout reports export-failed', async () => {
    nextJob = { kind: 'match', fake: 'hang-plan' }

    await runner({ exportTimeoutMs: 500 }).runOnce()

    expect(received.calls).toEqual(['claim', 'plan', 'failure'])

    expect(received.failures).toEqual([
      { code: 'export-failed', message: expect.stringContaining('plan was stopped after 500 ms') },
    ])
  })

  test('an export the machine killed while it waited for its files reports worker-error', async () => {
    nextJob = { kind: 'match', fake: 'kill-after-plan' }

    await runner().runOnce()

    expect(received.failures).toEqual([{ code: 'worker-error', message: expect.stringContaining('was killed') }])
  })

  test('a render that prints more than a pipe holds still ends', async () => {
    nextJob = { kind: 'match', fake: 'loud-render' }

    await runner().runOnce()

    expect(received.results).toHaveLength(1)
  })

  test('an export whose match is not drawn after all is stopped', async () => {
    const exporter = createExporter({ command: fakeExport })
    const renders: StartedRender[] = []

    const kept: Exporter = {
      ...exporter,
      startRender: (args, options) => {
        const started = exporter.startRender(args, options)

        renders.push(started)

        return started
      },
    }

    nextJob = { kind: 'match', fake: 'bad-plan' }

    await runner({ exporter: kept }).runOnce()

    expect(await Promise.all(renders.map((started) => started.render()))).toEqual([{ kind: 'stopped' }])
  })

  test('a render the machine killed reports worker-error, so the match is tried again', async () => {
    nextJob = { kind: 'match', fake: 'kill-render' }

    await runner().runOnce()

    expect(received.failures).toEqual([{ code: 'worker-error', message: expect.stringContaining('was killed') }])
  })

  test('a pack the api finds too large fails the job for good, since drawing it again makes the same one', async () => {
    isPackTooLarge = true
    nextJob = { kind: 'match', fake: 'ok' }

    await runner().runOnce()

    expect(received.failures).toEqual([{ code: 'export-failed', message: expect.stringContaining('413') }])
  })

  test('a render past its timeout reports export-failed', async () => {
    nextJob = { kind: 'match', fake: 'hang-render' }

    await runner({ exportTimeoutMs: 500, warmTimeoutMs: 60_000 }).runOnce()

    expect(received.calls.slice(-2)).toEqual(['render', 'failure'])
    expect(received.failures).toEqual([{ code: 'export-failed', message: expect.stringContaining('500 ms') }])
  })

  test('a render that throws fails the job with worker-error', async () => {
    const throwing: Exporter = {
      ...createExporter({ command: fakeExport }),
      startRender: () => {
        throw new Error('spawn failed')
      },
    }

    nextJob = { kind: 'match', fake: 'ok' }

    await runner({ exporter: throwing }).runOnce()

    expect(received.failures).toEqual([{ code: 'worker-error', message: expect.stringContaining('spawn failed') }])
  })

  test('renews the lease while the export runs', async () => {
    nextJob = { kind: 'match', fake: 'hang-render' }

    await runner({ renewEveryMs: 100, exportTimeoutMs: 500 }).runOnce()

    expect(received.renewals).toBeGreaterThanOrEqual(2)
  })

  test('a lease lost during the export stops it, sends nothing more and leaves no files', async () => {
    isLeaseGoneInRender = true
    nextJob = { kind: 'match', fake: 'hang-render' }

    const startedMs = Date.now()

    await runner({ renewEveryMs: 100, exportTimeoutMs: 10_000 }).runOnce()

    expect(Date.now() - startedMs).toBeLessThan(3000)
    expect(received.calls.filter((call) => call !== 'renew').at(-1)).toBe('render')
    expect(received.puts).toEqual([])
    expect(received.results).toEqual([])
    expect(received.failures).toEqual([])
    expect(readdirSync(join(root, 'work', 'art'))).toEqual([])
  })

  test('warms a patch: lists, asks, warms only what is missing, sends it, then every map of the patch', async () => {
    const [presentMap, newMap] = warmMaps as [string, string]

    storedJson(presentMap, { mapId: 6, patch: '11.00' })
    nextJob = { kind: 'warm' }

    await runner().runOnce()

    expect(received.calls).toEqual([
      'claim',
      'warm --list',
      'missing',
      `get ${presentMap}`,
      'warm',
      'missing',
      ...received.puts.map(() => 'put'),
      'result',
    ])

    expect(received.puts.sort()).toEqual([warmGroup, fakeSheet(warmGroup).path, newMap, fakeSheet(newMap).path].sort())

    expect(received.results).toEqual([
      {
        manifest: null,
        maps: expect.arrayContaining([
          { patch: '11.00', mapId: 6, path: presentMap },
          { patch: '11.00', mapId: 7, path: newMap },
        ]),
        artFormat: 3,
      },
    ])
  })

  test('a warm that leaves a level out still completes, and each step warns of the level and the job', async () => {
    const [warmedMap] = warmMaps as [string, string]

    nextJob = { kind: 'warm', patch: '11.03' }

    await runner().runOnce()

    expect(received.failures).toEqual([])

    expect(received.results).toEqual([
      { manifest: null, maps: [{ patch: '11.03', mapId: 6, path: warmedMap }], artFormat: 3 },
    ])

    const skipped = 'warm: Brawlhaven (map 7) is left out: read level layout: Bare.png has no W or H'

    expect(warnings()).toEqual([
      `export warm --list for job ${jobId}: ${skipped}`,
      `export warm for job ${jobId}: ${skipped}`,
    ])
  })

  test('a warning is cut at 500 characters', async () => {
    const listed = `export warm --list for job ${jobId}: `
    const warned = longWarmSkip.slice('warning: '.length)

    nextJob = { kind: 'warm', patch: '11.04' }

    await runner().runOnce()

    expect(warned.length).toBeGreaterThan(500)
    expect(warnings()[0]).toBe(`${listed}${warned.slice(0, 500)}`)
    expect(warnings()[0]).toHaveLength(listed.length + 500)
  })

  test('the progress a warm writes to stderr is not a warning', async () => {
    nextJob = { kind: 'warm' }

    await runner().runOnce()

    expect(received.results).toHaveLength(1)
    expect(warnings()).toEqual([])
  })

  test('steps that write nothing to stderr warn of nothing', async () => {
    nextJob = { kind: 'match', fake: 'ok' }

    await runner().runOnce()

    expect(received.results).toHaveLength(1)
    expect(warnings()).toEqual([])
  })

  test('a warm runs under its own timeout, not the one for a match', async () => {
    nextJob = { kind: 'warm', patch: '11.01' }

    await runner({ exportTimeoutMs: 60_000, warmTimeoutMs: 500 }).runOnce()

    expect(received.calls.slice(-2)).toEqual(['warm', 'failure'])
    expect(received.failures).toEqual([{ code: 'export-failed', message: expect.stringContaining('500 ms') }])
  })

  test('a job for a patch the worker has no game folder for reports export-failed', async () => {
    nextJob = { kind: 'warm' }

    await runner({ gameRoot: join(root, 'nowhere') }).runOnce()

    expect(received.failures).toEqual([{ code: 'export-failed', message: expect.stringContaining('11.00') }])
  })

  describe('a match of a patch whose sets are drawn', () => {
    const index = fakeSetIndex('11.00')

    beforeEach(() => {
      bucket.set(index.path, new TextEncoder().encode(index.text))
    })

    test('is drawn from its sets: the index and sets come down, the plan and render name them, the manifest is format 4', async () => {
      for (const path of fakeMatchSets) {
        storedJson(path, { format: 4, sheets: [] })
      }

      nextJob = { kind: 'match', fake: 'ok', setIndex: index.path }

      expect(await runner({ setFormat: 4 }).runOnce()).toBe('done')

      // the sets are read at once, so they come in in any order
      const reads = received.calls.filter((call) => call.startsWith('get '))
      const steps = received.calls.map((call) => (reads.indexOf(call) > 0 ? 'get a set' : call))

      expect(steps).toEqual([
        'claim',
        `get ${index.path}`,
        'plan',
        'missing',
        'missing',
        ...fakeMatchSets.map(() => 'get a set'),
        // no game process stops for it
        'render',
        'missing',
        ...received.puts.map(() => 'put'),
        'packed-result',
      ])

      expect(reads.slice(1).sort()).toEqual(fakeMatchSets.map((path) => `get ${path}`).sort())

      expect(argsOf('render').slice(-2)).toEqual(['--sets', expect.stringMatching(/\.sets\.json$/)])

      // the render reads the sets' files to cut them down, but they aren't offered for upload, and neither are the
      // files only this match draws with, which go up in its pack
      const offered = received.asked.at(-1) ?? []

      expect(offered.length).toBeGreaterThan(0)
      expect(offered.filter((path) => [...fakeMatchSets, fakeCutGroup, fakePack().path].includes(path))).toEqual([])

      expect(received.results).toEqual([
        {
          manifest: { format: 4, map: { layout: fakeMap }, art: [fakeCutGroup, ...fakeGroups] },
          maps: [{ patch: '11.00', mapId: fakeMapId, path: fakeMap }],
          artFormat: 4,
          packed: [fakePack().path, fakeCutGroup],
        },
      ])

      expect(received.claims).toEqual([
        { build: 'dev-test', patches: ['11.00'], libraryPatches: [], artFormat: 3, setFormat: 4 },
      ])
    })

    test('the next match of the patch reads neither the index nor the sets again', async () => {
      for (const path of fakeMatchSets) {
        storedJson(path, { format: 4, sheets: [] })
      }

      const twice = runner({ setFormat: 4 })

      nextJob = { kind: 'match', fake: 'ok', setIndex: index.path }
      await twice.runOnce()

      const firstCalls = received.calls.length

      nextJob = { kind: 'match', fake: 'ok', setIndex: index.path }
      await twice.runOnce()

      const secondReads = received.calls.slice(firstCalls).filter((call) => call.startsWith('get '))

      expect(secondReads.filter((call) => !call.startsWith('get art/') && !call.startsWith('get maps/'))).toEqual([])
      expect(secondReads.filter((call) => fakeMatchSets.includes(call.slice(4)))).toEqual([])
      expect(received.results).toHaveLength(2)
    })

    // every other file is stored, the class sets too, which don't stand in for their merged group
    test.each([
      ['a set', fakeMatchSets[0]],
      ['the merged group', fakeMerge],
    ])('waits while the art bucket lacks %s: the job goes back and nothing is drawn or sent', async (_, lacking) => {
      for (const path of [...fakeSets, ...fakeMatchSets].filter((path) => path !== lacking)) {
        storedJson(path, { format: 4, sheets: [] })
      }

      nextJob = { kind: 'match', fake: 'ok', setIndex: index.path }

      expect(await runner({ setFormat: 4 }).runOnce()).toBe('done')

      expect(received.calls).toEqual(['claim', `get ${index.path}`, 'plan', 'missing', 'wait'])
      expect(received.puts).toEqual([])
      expect(received.results).toEqual([])
      expect(received.failures).toEqual([])
    })

    // the export refuses such an index and exits 1, which would fail the match for good
    async function drawnWithout(refusedIndex: { path: string; text: string }, setFormat: number) {
      bucket.set(refusedIndex.path, new TextEncoder().encode(refusedIndex.text))
      nextJob = { kind: 'match', fake: 'ok', setIndex: refusedIndex.path }

      expect(await runner({ setFormat }).runOnce()).toBe('done')

      expect(received.calls.slice(0, 3)).toEqual(['claim', `get ${refusedIndex.path}`, 'plan'])
      expect(argsOf('render')).not.toContain('--sets')
      expect(received.failures).toEqual([])

      expect(received.results).toEqual([
        {
          manifest: { format: 3, map: { layout: fakeMap }, art: fakeGroups },
          maps: [{ patch: '11.00', mapId: fakeMapId, path: fakeMap }],
          artFormat: 3,
          packed: [fakePack().path],
        },
      ])
    }

    test.each([3, 5])('a worker drawing format %d sets draws the match without a format 4 index', async (setFormat) => {
      await drawnWithout(index, setFormat)

      expect(warnings()).toEqual([
        `art job ${jobId}: draws the match without ${index.path}: its sets are format 4, the export draws ${setFormat}`,
      ])
    })

    test("a match draws without an index named from another BrawlhallaAir.swf than its game folder's", async () => {
      const otherGame = fakeSetIndex('11.00', { game: 'f'.repeat(64) })

      await drawnWithout(otherGame, 4)

      expect(warnings()).toEqual([
        `art job ${jobId}: draws the match without ${otherGame.path}: it was named from another BrawlhallaAir.swf ` +
          `than ${join(root, 'games', '11.00')}'s`,
      ])
    })

    test('a match draws without an index that is not one', async () => {
      const notAnIndex = { path: `sets/${'9'.repeat(32)}.json`, text: 'not json' }

      await drawnWithout(notAnIndex, 4)

      expect(warnings()).toEqual([
        `art job ${jobId}: draws the match without ${notAnIndex.path}: it is not a set index`,
      ])
    })

    test('a claim naming a set index outside the store layout is refused before anything is read', async () => {
      nextJob = { kind: 'match', fake: 'ok', setIndex: '../sets.json' }

      await expect(runner({ setFormat: 4 }).runOnce()).rejects.toThrow('x-art-set-index')
      expect(received.calls).toEqual(['claim'])
    })
  })

  describe('a predraw job', () => {
    const index = fakeSetIndex('11.00')

    function setFiles(paths: string[]): string[] {
      return paths.flatMap((path) => [...fakeSetSheets(path).map((sheet) => sheet.path), path])
    }

    test("draws a patch's sets: names them, asks, draws what is missing, merges, sends sheets, sets, then the index", async () => {
      nextJob = { kind: 'predraw' }

      expect(await runner({ setFormat: 4 }).runOnce()).toBe('done')

      expect(received.calls).toEqual([
        'claim',
        'predraw name',
        'missing',
        'predraw draw',
        'missing',
        ...setFiles(fakeDrawnAhead).map(() => 'put'),
        'claim',
        'missing',
        'predraw merge',
        'missing',
        'put',
        'missing',
        'put',
        'result',
      ])

      expect(argsOf('predraw name')).toContain('11.00')
      expect(argsOf('predraw name').join(' ')).toContain('--effect-pixels-per-unit 0.6')
      expect(argsOf('predraw draw')).not.toContain('--check')
      expect(argsOf('predraw draw').join(' ')).toContain('--shard 1/1')

      const folders = received.puts.map((path) => path.slice(0, path.indexOf('/')))

      const sheets = setFiles(fakeDrawnAhead)
        .filter((path) => path.startsWith('sheets/'))
        .map(() => 'sheets')

      expect(folders).toEqual([...sheets, ...fakeDrawnAhead.map(() => 'art'), 'art', 'sets'])
      expect(received.puts.slice(-2)).toEqual([fakeMerge, index.path])
      expect(received.puts.sort()).toEqual([...setFiles(fakeDrawnAhead), fakeMerge, index.path].sort())
      expect(new TextDecoder().decode(bucket.get(index.path))).toBe(index.text)
      expect(received.results).toEqual([{ manifest: null, maps: [], artFormat: 3, setIndex: index.path }])
    })

    test.each(fakeDrawnAhead)(
      'run again with %s in the art bucket, draws and sends only the others',
      async (stored) => {
        const rest = fakeDrawnAhead.filter((path) => path !== stored)

        for (const path of setFiles([stored])) {
          storedJson(path, {})
        }

        nextJob = { kind: 'predraw' }

        await runner({ setFormat: 4 }).runOnce()

        expect(received.haves.get('predraw draw')).toEqual([stored])
        expect(received.puts.sort()).toEqual([...setFiles(rest), fakeMerge, index.path].sort())
        expect(received.results).toEqual([{ manifest: null, maps: [], artFormat: 3, setIndex: index.path }])
      },
    )

    test('run again after the class sets were sent, merges from them and sends only the merged group', async () => {
      const classSets = fakeSets.slice(2)

      for (const path of setFiles(fakeDrawnAhead)) {
        storedJson(path, { sheets: [path] })
      }

      nextJob = { kind: 'predraw' }

      await runner({ setFormat: 4 }).runOnce()

      expect(received.calls).toContain(`get ${classSets[0]}`)
      expect(received.calls).toContain(`get ${classSets[1]}`)
      expect(received.puts).toEqual([fakeMerge, index.path])
      expect(received.results).toEqual([{ manifest: null, maps: [], artFormat: 3, setIndex: index.path }])
    })

    test('a merged group already in the art bucket is not merged again, and its class sets stay up there', async () => {
      for (const path of [...setFiles(fakeDrawnAhead), fakeMerge]) {
        storedJson(path, {})
      }

      nextJob = { kind: 'predraw' }

      await runner({ setFormat: 4 }).runOnce()

      expect(received.calls.filter((call) => call.startsWith('get '))).toEqual([])
      expect(received.puts).toEqual([index.path])
      expect(received.results).toHaveLength(1)
    })

    test('a draw that fails some sets sends the ones it drew, but no merged group or index, and fails the job', async () => {
      const [failed, ...drawn] = [...fakeDrawnAhead].reverse() as [string, ...string[]]

      nextJob = { kind: 'predraw', patch: '11.03' }

      await runner({ setFormat: 4 }).runOnce()

      expect(received.calls).not.toContain('predraw merge')
      expect(received.puts.sort()).toEqual(setFiles(drawn).sort())
      expect(received.results).toEqual([])

      expect(received.failures).toEqual([
        { code: 'export-failed', message: `predraw draw failed 1 files: failed ${failed} a piece needs 24 colours` },
      ])
    })

    test('a merge that exits 3 sends the sets, but no index, and fails the job', async () => {
      nextJob = { kind: 'predraw', patch: '11.04' }

      await runner({ setFormat: 4 }).runOnce()

      expect(received.puts.sort()).toEqual(setFiles(fakeDrawnAhead).sort())
      expect(received.results).toEqual([])

      expect(received.failures).toEqual([
        {
          code: 'export-failed',
          message: `predraw merge failed 1 files: failed ${fakeMerge} a_Body is in two of its class sets`,
        },
      ])
    })

    test.each([
      ['a merged group', fakeMerge],
      ['an effect', fakeEffect],
    ])('no index is sent while the art bucket lacks %s it names', async (_, lacking) => {
      nextJob = { kind: 'predraw' }
      lostUploads = new Set([lacking])

      await runner({ setFormat: 4 }).runOnce()

      expect(received.puts).not.toContain(index.path)
      expect(received.results).toEqual([])

      expect(received.failures).toEqual([
        { code: 'export-failed', message: `the art bucket lacks 1 files ${index.path} names: ${lacking}` },
      ])
    })

    test('a draw past its timeout sends the set it finished, but no index, and fails the job', async () => {
      const finished = fakeDrawnAhead.slice(0, 2)

      nextJob = { kind: 'predraw', patch: '11.01' }

      // two parts share the time, and each draws one set before it hangs
      const timeouts = { exportTimeoutMs: 60_000, predrawTimeoutMs: 3000, predrawParts: 2 }

      await runner({ setFormat: 4, ...timeouts }).runOnce()

      expect(received.puts.sort()).toEqual(setFiles(finished).sort())
      expect(received.results).toEqual([])
      expect(received.failures).toEqual([{ code: 'export-failed', message: expect.stringContaining('1500 ms') }])
    })

    // the export, with this many matches queued once the first part of the draw runs
    function matchesDuringFirstPart(count: number, fake: string): Exporter {
      const exporter = createExporter({ command: fakeExport })
      let left = count

      const queueMatch = () => {
        if (left > 0) {
          left -= 1
          claimedJobId = matchJobId
          nextJob = { kind: 'match', fake }
        }
      }

      return {
        run: (args, options) => {
          if (args.includes('--shard') && args[args.indexOf('--shard') + 1]?.startsWith('1/')) {
            queueMatch()
          }

          return exporter.run(args, options)
        },
        startRender: (args, options) => {
          queueMatch()

          return exporter.startRender(args, options)
        },
      }
    }

    test('a backlog of matches does not hold up the next part', async () => {
      nextJob = { kind: 'predraw' }

      await runner({
        setFormat: 4,
        predrawParts: 2,
        exporter: recorded(matchesDuringFirstPart(25, 'no-animations')),
      }).runOnce()

      const steps = received.calls.filter((call) => call === 'plan' || call === 'predraw draw')
      const secondPart = steps.lastIndexOf('predraw draw')

      expect(steps.slice(1, secondPart)).toEqual(Array.from({ length: 20 }, () => 'plan'))
      expect(steps.slice(secondPart + 1)).toEqual(Array.from({ length: 5 }, () => 'plan'))
    })

    test('sends sheets a killed worker left behind before the set that names them', async () => {
      const [firstSet] = fakeDrawnAhead as [string, ...string[]]
      const [leftover] = fakeSetSheets(firstSet) as [{ path: string; bytes: Uint8Array }]
      const store = join(root, 'work', 'art', `${jobId}.store`)

      mkdirSync(join(store, 'sheets'), { recursive: true })
      writeFileSync(join(store, leftover.path), leftover.bytes)
      nextJob = { kind: 'predraw' }

      await runner({ setFormat: 4, predrawParts: 2 }).runOnce()

      expect(received.puts).toContain(leftover.path)
      expect(received.failures).toEqual([])
      expect(received.results).toHaveLength(1)
    })

    test('draws in parts, sends each part once, and draws a match that waits between two of them', async () => {
      nextJob = { kind: 'predraw' }

      const exporter = matchesDuringFirstPart(1, 'ok')

      await runner({ setFormat: 4, predrawParts: 2, exporter: recorded(exporter) }).runOnce()

      const steps = received.calls.filter((call) => !/^(claim|missing|put|get .*)$/.test(call))

      const shards = received.exports
        .filter((args) => args[1] === 'draw')
        .map((args) => args[args.indexOf('--shard') + 1])

      expect(steps).toEqual([
        'predraw name',
        'predraw draw',
        'plan',
        'render',
        'packed-result',
        'predraw draw',
        'predraw merge',
        'result',
      ])

      expect(shards).toEqual(['1/2', '2/2'])
      expect(received.puts).toHaveLength(new Set(received.puts).size)
      expect(received.puts).toEqual(expect.arrayContaining([...setFiles(fakeDrawnAhead), fakeMerge, index.path]))
      expect(received.results.map((result) => result.setIndex)).toEqual([undefined, index.path])
      expect(received.failures).toEqual([])
    })

    test('a part that fails some sets does not stop the parts after it', async () => {
      const failed = fakeDrawnAhead.at(-1) as string
      const failedPart = ((fakeDrawnAhead.length - 1) % 3) + 1

      nextJob = { kind: 'predraw', patch: '11.03' }

      const errors = spyOn(console, 'error').mockImplementation(() => undefined)

      await runner({ setFormat: 4, predrawParts: 3 }).runOnce()

      const logged = errors.mock.calls.map((call) => String(call[0]))

      errors.mockRestore()

      expect(received.calls.filter((call) => call === 'predraw draw')).toHaveLength(3)
      expect(received.puts.sort()).toEqual(setFiles(fakeDrawnAhead.slice(0, -1)).sort())
      expect(logged).toEqual([expect.stringContaining(`part ${failedPart} of 3`)])
      expect(received.failures).toEqual([{ code: 'export-failed', message: expect.stringContaining(failed) }])
    })

    test('goes on when the claim between two parts fails', async () => {
      nextJob = { kind: 'predraw' }

      const errors = spyOn(console, 'error').mockImplementation(() => undefined)
      const art = artClient()
      let claims = 0

      const claim: typeof art.claim = (report) => {
        claims += 1

        return claims === 1 ? art.claim(report) : Promise.reject(new Error('the api is down'))
      }

      await runner({ setFormat: 4, predrawParts: 2, art: { ...art, claim } }).runOnce()

      errors.mockRestore()

      expect(claims).toBe(3)
      expect(received.results).toEqual([{ manifest: null, maps: [], artFormat: 3, setIndex: index.path }])
    })

    test('a draw is checked when the worker is set to', async () => {
      nextJob = { kind: 'predraw' }

      await runner({ setFormat: 4, isPredrawChecked: true }).runOnce()

      expect(argsOf('predraw draw')).toContain('--check')
      expect(received.results).toHaveLength(1)
    })
  })

  test('is idle when there is no job, and leaves no files behind', async () => {
    nextJob = { kind: 'match', fake: 'ok' }

    await runner().runOnce()

    expect(await runner().runOnce()).toBe('idle')
    expect(readdirSync(join(root, 'work', 'art'))).toEqual([])
  })
})

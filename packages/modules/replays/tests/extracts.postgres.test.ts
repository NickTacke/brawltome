import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'bun:test'
import { randomUUID } from 'node:crypto'
import type { Accounts } from '@brawltome/accounts'
import type { TestDatabase } from '@brawltome/foundation/testing'
import { createTestDatabase, silentLogger } from '@brawltome/foundation/testing'
import { listPendingExtracts, queueExtract, readExtract } from '../extracts'
import { cleanupReplayFiles } from '../file-cleanup'
import type { Priority } from '../job-priority'
import { claimJob, completeJob, failJob } from '../jobs'
import type { ReplaysDeps } from '../model'
import { inspectReplayQueue } from '../queue-inspection'
import { readReplayData } from '../replay-data'
import type { UploadFile } from '../replay-files'
import { readReplayFile, storeReplayFile, trackReplayFile } from '../replay-files'
import { readReplayTimeline } from '../replay-timeline'
import { gunzipJson } from '../stored-json'
import { uploadReplays } from '../upload'
import { noteWorkerReport } from '../worker-report'
import { lineLaunches } from './fixtures/hurtboxes-launches'
import { makeLine } from './fixtures/lines'
import { fakeReplay } from './fixtures/replays'
import { createMemoryObjectStore, replaysTestModules } from './testing'

const connectionString = process.env.DATABASE_URL
const report = { build: 'dev-1', patches: ['11.00'], artFormat: null }
const dayMs = 24 * 60 * 60 * 1000

describe.skipIf(!connectionString)('replay extracts', () => {
  let database: TestDatabase
  let deps: ReplaysDeps & { objectStore: ReturnType<typeof createMemoryObjectStore> }
  const primaryPlayers = new Map<string, number>()

  beforeAll(async () => {
    database = await createTestDatabase({ label: 'replays_extracts', modules: replaysTestModules })
  }, 20_000)

  afterAll(async () => {
    await database?.drop()
  }, 20_000)

  beforeEach(async () => {
    await database.sql`
      TRUNCATE replays.art_jobs, replays.jobs, replays.match_uploads, replays.match_players, replays.matches,
        replays.uploads, replays.extracts, replays.replay_files, replays.worker_reports, replays.builds
    `

    await database.sql`UPDATE replays.maintenance SET last_run_at = 'epoch'`

    const accounts = {
      getPrimaryPlayerVerificationState: async (accountId: string) => {
        const brawlhallaId = primaryPlayers.get(accountId)

        return {
          primaryPlayer: brawlhallaId ? { brawlhallaId, name: null, verifiedAt: new Date() } : null,
          attempts: [],
        }
      },
    } as unknown as Accounts

    deps = { database, objectStore: createMemoryObjectStore(), artStore: null, accounts, logger: silentLogger }
  })

  function fileOf(bytes: Uint8Array): File {
    return new File([new Uint8Array(bytes)], 'a.replay')
  }

  // what a replay api parse request does with its file
  async function requestExtract(upload: UploadFile, priority?: Priority) {
    const read = await readReplayFile(upload)

    if ('rejection' in read) {
      return read
    }

    await storeReplayFile(deps, read.file)
    await database.sql.begin((transaction) => queueExtract(deps.objectStore, transaction, read.file, priority))

    return { digest: read.file.digest }
  }

  async function requested(replay = fakeReplay(), priority?: Priority) {
    const request = await requestExtract(fileOf(replay.bytes), priority)

    expect(request).toEqual({ digest: replay.digest })

    return replay
  }

  async function uploadAs(brawlhallaId: number, bytes: Uint8Array) {
    const accountId = randomUUID()

    await database.sql`INSERT INTO accounts.users (id) VALUES (${accountId})`
    primaryPlayers.set(accountId, brawlhallaId)

    const [outcome] = await uploadReplays(deps, { accountId, isOperator: false, files: [fileOf(bytes)] })

    return outcome
  }

  async function keepPrivate(digest: string): Promise<void> {
    await database.sql`UPDATE replays.replay_files SET is_private = true WHERE digest = ${digest}`
  }

  async function completeNext(line = makeLine()) {
    const claimed = await claimJob(deps, report)

    expect(claimed).not.toBeNull()

    return completeJob(deps, {
      jobId: claimed?.jobId as string,
      leaseToken: claimed?.leaseToken as string,
      line,
    })
  }

  // a custom room read before those became matches, whose line an extract keeps
  async function storedExtract(line = makeLine({ queue: 'custom' })) {
    const replay = await requested()
    const lineKey = `lines/${replay.hex}/dev-1-${randomUUID()}.json.gz`

    await deps.objectStore.put(lineKey, Bun.gzipSync(new TextEncoder().encode(line)), 'application/gzip')

    await database.sql`
      UPDATE replays.extracts SET build = 'dev-1', patch = '11.00', line_key = ${lineKey}, is_reliable = true,
        completed_at = clock_timestamp()
      WHERE digest = ${replay.digest}
    `

    await database.sql`UPDATE replays.jobs SET status = 'completed' WHERE digest = ${replay.digest}`

    return replay
  }

  async function jobsOf(digest: string): Promise<Array<{ kind: string; status: string }>> {
    const jobs = await database.sql<Array<{ kind: string; status: string }>>`
      SELECT kind, status FROM replays.jobs WHERE digest = ${digest} ORDER BY created_at
    `

    return [...jobs]
  }

  async function matchCount(): Promise<number> {
    const [row] = await database.sql<Array<{ count: number }>>`SELECT count(*)::int AS count FROM replays.matches`

    return row?.count ?? 0
  }

  test('a request stores the file and queues an extract job', async () => {
    const replay = await requested()

    expect(await jobsOf(replay.digest)).toEqual([{ kind: 'extract', status: 'pending' }])
    expect(deps.objectStore.keys()).toEqual([`replays/${replay.hex}.replay`])
    expect(await readExtract(database.sql, replay.digest)).toEqual({ status: 'queued' })
  })

  test('a file without the zlib header or over 2 MiB is refused and nothing is written', async () => {
    const notReplay = new File([new Uint8Array([1, 2, 3])], 'a.replay')
    const tooLarge = { name: 'a.replay', size: 3 * 1024 * 1024, arrayBuffer: () => Promise.reject(new Error('read')) }

    expect(await requestExtract(notReplay)).toEqual({ rejection: 'not-a-replay' })
    expect(await requestExtract(tooLarge)).toEqual({ rejection: 'too-large' })
    expect(deps.objectStore.keys()).toEqual([])

    const [jobs] = await database.sql<Array<{ count: number }>>`SELECT count(*)::int AS count FROM replays.jobs`

    expect(jobs?.count).toBe(0)
  })

  test('the worker takes site uploads first, then extracts, then re-parses', async () => {
    const reparse = fakeReplay()

    await database.sql`INSERT INTO replays.replay_files (digest, byte_size) VALUES (${reparse.digest}, 64)`
    await database.sql`INSERT INTO replays.jobs (digest, kind) VALUES (${reparse.digest}, 'reparse')`
    await deps.objectStore.put(`replays/${reparse.hex}.replay`, reparse.bytes, 'application/octet-stream')
    await requested()
    await uploadAs(1001, fakeReplay().bytes)

    const kinds: string[] = []

    for (let claim = 0; claim < 3; claim++) {
      kinds.push((await claimJob(deps, report))?.kind ?? 'none')
    }

    expect(kinds).toEqual(['parse', 'extract', 'reparse'])
  })

  test('a low priority extract waits behind the others, and ahead of re-parses', async () => {
    const reparsed = fakeReplay()

    await requested(reparsed)
    await database.sql`UPDATE replays.jobs SET kind = 'reparse'`

    const low = await requested(fakeReplay(), { isLowPriority: true })
    const normal = await requested()
    const claimed = [await claimJob(deps, report), await claimJob(deps, report), await claimJob(deps, report)]

    expect(claimed.map((job) => job?.digest)).toEqual([normal.digest, low.digest, reparsed.digest])
  })

  test('a waiting low priority extract moves up once somebody else sends the same file', async () => {
    const first = await requested(fakeReplay(), { isLowPriority: true })
    const second = await requested(fakeReplay(), { isLowPriority: true })
    const third = await requested(fakeReplay(), { isLowPriority: true })

    await requested(second)
    await uploadAs(1, third.bytes)

    const claimed = [await claimJob(deps, report), await claimJob(deps, report), await claimJob(deps, report)]

    expect(claimed.map((job) => job?.digest)).toEqual([second.digest, third.digest, first.digest])
  })

  test('a low priority request leaves the place of a waiting extract alone', async () => {
    const waiting = await requested()

    await requested()
    await requested(waiting, { isLowPriority: true })

    expect((await claimJob(deps, report))?.digest).toBe(waiting.digest)
  })

  test('a custom room sent to the replay api becomes a match with no uploader, and keeps its line and file', async () => {
    const replay = await requested()

    expect(await completeNext(makeLine({ queue: 'custom', isReliable: false }))).toBe('completed')
    expect(await jobsOf(replay.digest)).toEqual([{ kind: 'extract', status: 'completed' }])
    expect((await database.sql`SELECT 1 FROM replays.match_uploads`).length).toBe(0)

    expect(await readExtract(database.sql, replay.digest)).toEqual({
      status: 'done',
      build: 'dev-1',
      patch: '11.00',
      isReliable: false,
    })

    const matches = await database.sql<Array<{ lineKey: string }>>`
      SELECT timeline_key AS "lineKey" FROM replays.matches WHERE digest = ${replay.digest} AND is_custom
    `

    expect(matches).toHaveLength(1)
    expect(matches[0]?.lineKey).toStartWith(`lines/${replay.hex}/dev-1-`)
    expect(deps.objectStore.keys()).toContain(matches[0]?.lineKey)
    expect(deps.objectStore.keys()).toContain(`replays/${replay.hex}.replay`)
  })

  test('a ranked game sent to the replay api becomes a match with no uploader', async () => {
    const replay = await requested()

    expect(await completeNext()).toBe('completed')
    expect(await jobsOf(replay.digest)).toEqual([{ kind: 'extract', status: 'completed' }])
    expect(await matchCount()).toBe(1)

    const [match] = await database.sql<Array<{ id: string; isRanked: boolean; timelineKey: string }>>`
      SELECT id, is_ranked AS "isRanked", timeline_key AS "timelineKey" FROM replays.matches
      WHERE digest = ${replay.digest}
    `

    expect(match?.isRanked).toBe(true)

    const uploads = await database.sql`SELECT 1 FROM replays.match_uploads WHERE match_id = ${match?.id}`

    expect(uploads.length).toBe(0)

    // the parse reads done from the match's line, and its waiting extract is gone
    expect(await readExtract(database.sql, replay.digest)).toMatchObject({ status: 'done', build: 'dev-1' })
    expect((await database.sql`SELECT 1 FROM replays.extracts`).length).toBe(0)

    // the line the match page and the api both read, and the file it came from
    expect(deps.objectStore.keys()).toContain(match?.timelineKey)
    expect(deps.objectStore.keys()).toContain(`replays/${replay.hex}.replay`)
  })

  // the game calls free for all, 3v3 and the brawl of the week other
  test.each(['unranked', 'other'] as const)(
    'a game of the %s queue sent to the replay api becomes a match too',
    async (queue) => {
      const replay = await requested()

      expect(await completeNext(makeLine({ queue }))).toBe('completed')
      expect(await matchCount()).toBe(1)
      expect(await readExtract(database.sql, replay.digest)).toMatchObject({ status: 'done' })
    },
  )

  test('a stranger waiting on a private game the replay api asked for is turned away', async () => {
    const replay = fakeReplay()
    const stranger = await uploadAs(7777, replay.bytes)

    await requested(replay)
    await keepPrivate(replay.digest)

    expect(await completeNext()).toBe('completed')
    expect(await matchCount()).toBe(1)

    const [row] = await database.sql<Array<{ status: string; code: string | null }>>`
      SELECT status, rejection->>'code' AS code FROM replays.uploads WHERE id = ${stranger?.uploadId as string}
    `

    expect(row).toEqual({ status: 'rejected', code: 'not-your-match' })
  })

  test('the cleanup keeps the file and line of a ranked game from the replay api', async () => {
    const replay = await requested()

    await completeNext()
    await database.sql`UPDATE replays.replay_files SET created_at = clock_timestamp() - interval '30 days'`

    const [match] = await database.sql<Array<{ timelineKey: string }>>`
      SELECT timeline_key AS "timelineKey" FROM replays.matches WHERE digest = ${replay.digest}
    `

    expect(await cleanupReplayFiles(deps, new Date())).toBe(0)
    expect(deps.objectStore.keys()).toContain(match?.timelineKey)
    expect(deps.objectStore.keys()).toContain(`replays/${replay.hex}.replay`)
    expect(await readExtract(database.sql, replay.digest)).toMatchObject({ status: 'done' })
  })

  test('a site upload by a player in the match turns the shared extract job into a match', async () => {
    const replay = await requested()
    const upload = await uploadAs(1001, replay.bytes)

    expect(await jobsOf(replay.digest)).toEqual([{ kind: 'extract', status: 'pending' }])
    expect(await completeNext(makeLine({ queue: 'custom' }))).toBe('completed')
    expect(await matchCount()).toBe(1)

    const [row] = await database.sql<Array<{ status: string }>>`
      SELECT status FROM replays.uploads WHERE id = ${upload?.uploadId as string}
    `

    expect(row?.status).toBe('done')
    expect(await readExtract(database.sql, replay.digest)).toMatchObject({ status: 'done', build: 'dev-1' })

    const extracts = await database.sql`SELECT 1 FROM replays.extracts`

    expect(extracts.length).toBe(0)
  })

  test('a request joining a site parse nobody may show makes it a match instead of failing it', async () => {
    const replay = fakeReplay()
    const stranger = await uploadAs(7777, replay.bytes)

    await requested(replay)
    await keepPrivate(replay.digest)

    expect(await jobsOf(replay.digest)).toEqual([{ kind: 'parse', status: 'pending' }])
    expect(await completeNext(makeLine({ queue: 'custom' }))).toBe('completed')
    expect(await jobsOf(replay.digest)).toEqual([{ kind: 'parse', status: 'completed' }])
    expect(await matchCount()).toBe(1)
    expect(await readExtract(database.sql, replay.digest)).toMatchObject({ status: 'done' })
    expect(deps.objectStore.keys()).toContain(`replays/${replay.hex}.replay`)

    const [row] = await database.sql<Array<{ status: string; code: string | null }>>`
      SELECT status, rejection->>'code' AS code FROM replays.uploads WHERE id = ${stranger?.uploadId as string}
    `

    expect(row).toEqual({ status: 'rejected', code: 'not-your-match' })
  })

  test('a request for a file that is a match already reads it from the match and queues nothing', async () => {
    const replay = fakeReplay()

    await uploadAs(1001, replay.bytes)
    await completeNext()
    await requested(replay)

    expect(await jobsOf(replay.digest)).toEqual([{ kind: 'parse', status: 'completed' }])
    expect(await readExtract(database.sql, replay.digest)).toMatchObject({ status: 'done', build: 'dev-1' })
  })

  test('a request for a file already extracted queues nothing and keeps it longer', async () => {
    const replay = await storedExtract()

    await database.sql`UPDATE replays.extracts SET requested_at = clock_timestamp() - interval '3 days'`
    await requested(replay)

    expect(await jobsOf(replay.digest)).toEqual([{ kind: 'extract', status: 'completed' }])

    const [extract] = await database.sql<Array<{ isFresh: boolean }>>`
      SELECT requested_at > clock_timestamp() - interval '1 minute' AS "isFresh" FROM replays.extracts
    `

    expect(extract?.isFresh).toBe(true)
  })

  test('a failed extract reads as failed, and a new request queues it again', async () => {
    const replay = await requested()
    const claimed = await claimJob(deps, report)

    await failJob(deps, {
      jobId: claimed?.jobId as string,
      leaseToken: claimed?.leaseToken as string,
      code: 'patch-not-supported',
      message: 'replay version 260',
    })

    expect(await readExtract(database.sql, replay.digest)).toEqual({
      status: 'failed',
      failure: 'patch-not-supported',
    })

    await requested(replay)

    expect(await readExtract(database.sql, replay.digest)).toEqual({ status: 'queued' })
  })

  test('a failed extract reads as gone once the cleanup expires its request', async () => {
    const replay = await requested()
    const claimed = await claimJob(deps, report)

    await failJob(deps, {
      jobId: claimed?.jobId as string,
      leaseToken: claimed?.leaseToken as string,
      code: 'patch-not-supported',
      message: 'replay version 260',
    })

    await database.sql`UPDATE replays.extracts SET requested_at = clock_timestamp() - interval '8 days'`
    await cleanupReplayFiles(deps, new Date())

    expect(await readExtract(database.sql, replay.digest)).toEqual({ status: 'gone' })
  })

  test('a job whose file went missing fails, and the next request stores the file again', async () => {
    const replay = await requested()

    await deps.objectStore.delete(`replays/${replay.hex}.replay`)

    expect(await claimJob(deps, report)).toBeNull()
    expect(await readExtract(database.sql, replay.digest)).toEqual({ status: 'failed', failure: 'unreadable' })

    await requested(replay)

    expect(deps.objectStore.keys()).toEqual([`replays/${replay.hex}.replay`])
    expect((await claimJob(deps, report))?.digest).toBe(replay.digest)
  })

  test('a file nobody asked for, or a site parse nobody may show, reads as gone', async () => {
    const replay = fakeReplay()

    expect(await readExtract(database.sql, replay.digest)).toEqual({ status: 'gone' })

    await uploadAs(7777, replay.bytes)
    await keepPrivate(replay.digest)

    expect(await completeNext()).toBe('failed')
    expect(await readExtract(database.sql, replay.digest)).toEqual({ status: 'gone' })
  })

  test('only files with a parse to wait on are pending, not done, failed or re-parsed matches', async () => {
    // the worker takes the oldest first: the second fails, the third still waits
    const extracted = await storedExtract()
    const failed = await requested()
    const queued = await requested()
    const match = fakeReplay()

    expect(await listPendingExtracts(database.sql, [])).toEqual([])

    const claimed = await claimJob(deps, report)

    await failJob(deps, {
      jobId: claimed?.jobId as string,
      leaseToken: claimed?.leaseToken as string,
      code: 'game-error',
      message: 'bh-native exit 1',
    })

    await uploadAs(1001, match.bytes)
    await completeNext()
    await noteWorkerReport(deps, { build: 'dev-2', patches: ['11.00'], artFormat: null })
    await uploadAs(2002, extracted.bytes)

    // both have a job waiting, and a line already
    expect(await jobsOf(match.digest)).toEqual([
      { kind: 'parse', status: 'completed' },
      { kind: 'reparse', status: 'pending' },
    ])

    expect(await jobsOf(extracted.digest)).toEqual([
      { kind: 'extract', status: 'completed' },
      { kind: 'parse', status: 'pending' },
    ])

    const digests = [queued.digest, extracted.digest, failed.digest, match.digest, fakeReplay().digest]

    expect(await listPendingExtracts(database.sql, digests)).toEqual([queued.digest])
  })

  test('a site parse nobody may show takes the file with it, and a new request puts it back', async () => {
    const replay = fakeReplay()

    await uploadAs(7777, replay.bytes)
    await keepPrivate(replay.digest)

    expect(await completeNext()).toBe('failed')
    expect(deps.objectStore.keys()).toEqual([])

    await requested(replay)

    expect(deps.objectStore.keys()).toEqual([`replays/${replay.hex}.replay`])
    expect((await claimJob(deps, report))?.digest).toBe(replay.digest)
  })

  test('a file whose bytes went while a request was on its way gets them back under the lock', async () => {
    const replay = await requested()

    // what a cleanup leaves behind when it runs after a request has already seen the file alive
    await database.sql`UPDATE replays.replay_files SET deleted_at = clock_timestamp() WHERE digest = ${replay.digest}`
    await deps.objectStore.delete(`replays/${replay.hex}.replay`)

    await database.sql.begin((transaction) =>
      trackReplayFile(deps.objectStore, transaction, { digest: replay.digest, bytes: replay.bytes }),
    )

    const [file] = await database.sql<Array<{ deleted: boolean }>>`
      SELECT deleted_at IS NOT NULL AS deleted FROM replays.replay_files WHERE digest = ${replay.digest}
    `

    expect(file?.deleted).toBe(false)
    expect(deps.objectStore.keys()).toEqual([`replays/${replay.hex}.replay`])
  })

  test('a request that commits while the cleanup waits for the file keeps it', async () => {
    const replay = await requested()

    await database.sql`UPDATE replays.replay_files SET created_at = clock_timestamp() - interval '30 days'`
    await database.sql`DELETE FROM replays.jobs`
    await database.sql`DELETE FROM replays.extracts`

    const holding = Promise.withResolvers<void>()
    const committing = Promise.withResolvers<void>()

    const request = database.sql.begin(async (transaction) => {
      await trackReplayFile(deps.objectStore, transaction, { digest: replay.digest, bytes: replay.bytes })
      await transaction`INSERT INTO replays.extracts (digest) VALUES (${replay.digest})`

      holding.resolve()

      await committing.promise
    })

    await Promise.race([holding.promise, request])

    const cleanup = cleanupReplayFiles(deps, new Date())

    // long enough for the cleanup to reach the file's row and wait on the lock the request holds
    await Bun.sleep(100)
    committing.resolve()
    await request

    expect(await cleanup).toBe(0)
    expect(deps.objectStore.keys()).toEqual([`replays/${replay.hex}.replay`])
  })

  test('a new build re-parses matches only, never extracts', async () => {
    await storedExtract()
    await noteWorkerReport(deps, { build: 'dev-2', patches: ['11.00'], artFormat: null })

    const [jobs] = await database.sql<Array<{ count: number }>>`
      SELECT count(*)::int AS count FROM replays.jobs WHERE kind = 'reparse'
    `

    expect(jobs?.count).toBe(0)
  })

  test('the cleanup keeps an old file while its extract job waits', async () => {
    const replay = await requested()

    await database.sql`UPDATE replays.replay_files SET created_at = clock_timestamp() - interval '30 days'`
    await database.sql`UPDATE replays.extracts SET requested_at = clock_timestamp() - interval '30 days'`

    expect(await cleanupReplayFiles(deps, new Date())).toBe(0)
    expect(deps.objectStore.keys()).toEqual([`replays/${replay.hex}.replay`])
    expect(await readExtract(database.sql, replay.digest)).toEqual({ status: 'queued' })
  })

  test('the cleanup keeps an extract and its file for 7 days after the last request, then deletes both', async () => {
    const replay = await storedExtract()

    await database.sql`UPDATE replays.replay_files SET created_at = clock_timestamp() - interval '30 days'`
    await database.sql`UPDATE replays.extracts SET requested_at = clock_timestamp() - interval '6 days'`

    expect(await cleanupReplayFiles(deps, new Date())).toBe(0)
    expect(deps.objectStore.keys().length).toBe(2)

    expect(await cleanupReplayFiles(deps, new Date(Date.now() + 2 * dayMs))).toBe(1)
    expect(deps.objectStore.keys()).toEqual([])
    expect(await readExtract(database.sql, replay.digest)).toEqual({ status: 'gone' })
  })

  test('the data of a queued file is not there yet', async () => {
    const replay = await requested()

    expect(await readReplayData(deps, replay.digest)).toBeNull()
  })

  test('the data of an extract is trimmed from its line and no copy of it is kept', async () => {
    const replay = await storedExtract()

    const first = await readReplayData(deps, replay.digest)

    expect(gunzipJson(first as Uint8Array)).toMatchObject({ version: 1, build: 'dev-1', patch: '11.00' })

    expect(deps.objectStore.keys().filter((key) => key.startsWith('replay-data/'))).toEqual([])
    expect(await readReplayData(deps, replay.digest)).toEqual(first as Uint8Array)
  })

  test('the data of a file that is a match comes from the match', async () => {
    const replay = fakeReplay()

    await uploadAs(1001, replay.bytes)
    await completeNext()

    const data = gunzipJson((await readReplayData(deps, replay.digest)) as Uint8Array)

    expect(data).toMatchObject({ build: 'dev-1', match: { players: [{ brawlhallaId: 1001 }, { brawlhallaId: 1002 }] } })
  })

  test('an expired extract has no data', async () => {
    const replay = await storedExtract()

    await database.sql`UPDATE replays.extracts SET requested_at = clock_timestamp() - interval '8 days'`
    await database.sql`UPDATE replays.replay_files SET created_at = clock_timestamp() - interval '8 days'`
    await cleanupReplayFiles(deps, new Date())

    expect(deps.objectStore.keys()).toEqual([])
    expect(await readReplayData(deps, replay.digest)).toBeNull()
  })

  test('the timeline of a queued file is not there yet, and a line without one has none', async () => {
    const queued = await requested()

    expect(await readReplayTimeline(deps, queued.digest)).toEqual({ status: 'not-done' })

    await completeNext(makeLine({ queue: 'custom' }))

    expect(await readReplayTimeline(deps, queued.digest)).toEqual({ status: 'no-timeline' })
  })

  test('the timeline of an extract is trimmed from its line once and kept', async () => {
    const replay = await storedExtract(makeLine({ queue: 'custom', hasTimeline: true }))

    const first = await readReplayTimeline(deps, replay.digest)
    const gzipped = first.status === 'done' ? first.gzipped : new Uint8Array()

    expect(gunzipJson(gzipped)).toMatchObject({ version: 1, build: 'dev-1', patch: '11.00', stepMs: 16 })

    // the kept timeline answers even once the line it came from is gone
    for (const key of deps.objectStore.keys().filter((key) => key.startsWith('lines/'))) {
      await deps.objectStore.delete(key)
    }

    expect(await readReplayTimeline(deps, replay.digest)).toEqual({ status: 'done', gzipped })
  })

  test('logs a timeline field that is dropped for not fitting, with the digest', async () => {
    const replay = await requested()
    const line = JSON.parse(makeLine({ queue: 'custom', hasTimeline: true }))
    const logged: unknown[] = []

    const logger = {
      error: (event: string, _error?: unknown, attributes?: unknown) => {
        logged.push({ event, attributes })
      },
    }

    line.timeline.stage = { step: 2, cameraBounds: [null, 0, 4800, 2700] }
    await completeNext(JSON.stringify(line))
    await readReplayTimeline({ ...deps, logger }, replay.digest)

    expect(logged).toEqual([
      {
        event: 'replays.timeline.field_dropped',
        attributes: { digest: replay.digest, build: 'dev-1', field: 'stage' },
      },
    ])
  })

  test('logs how many launches are left out, and when none is left', async () => {
    const replay = await requested()
    const line = JSON.parse(makeLine({ queue: 'custom', hasTimeline: true }))
    const logged: unknown[] = []

    const logger = {
      error: (event: string, _error?: unknown, attributes?: unknown) => {
        logged.push({ event, attributes })
      },
    }

    line.timeline.launches = [
      { ...lineLaunches()[0], strength: null },
      { ...lineLaunches()[1], stunMs: null },
    ]

    await completeNext(JSON.stringify(line))
    await readReplayTimeline({ ...deps, logger }, replay.digest)

    const attributes = { digest: replay.digest, build: 'dev-1', field: 'launches' }

    expect(logged).toEqual([
      { event: 'replays.timeline.entries_dropped', attributes: { ...attributes, count: 2 } },
      { event: 'replays.timeline.field_emptied', attributes },
    ])
  })

  test('an expired extract takes its kept timeline with it', async () => {
    const replay = await storedExtract(makeLine({ queue: 'custom', hasTimeline: true }))

    await readReplayTimeline(deps, replay.digest)
    await database.sql`UPDATE replays.extracts SET requested_at = clock_timestamp() - interval '8 days'`
    await database.sql`UPDATE replays.replay_files SET created_at = clock_timestamp() - interval '8 days'`
    await cleanupReplayFiles(deps, new Date())

    expect(deps.objectStore.keys()).toEqual([])
    expect(await readReplayTimeline(deps, replay.digest)).toEqual({ status: 'not-done' })
  })

  test('an expired extract also takes the data kept before and the timeline kept by an older trim', async () => {
    const replay = await storedExtract(makeLine({ queue: 'custom', hasTimeline: true }))

    const [stored] = await database.sql<Array<{ build: string }>>`SELECT build FROM replays.extracts`
    const hex = replay.digest.replace(/^sha256:/, '')

    await deps.objectStore.put(`replay-data/${hex}/${stored?.build}/1.json.gz`, new Uint8Array([1]), 'application/gzip')
    await deps.objectStore.put(`replay-timeline/${hex}/${stored?.build}/1.json.gz`, new Uint8Array([1]), 'x')
    await database.sql`UPDATE replays.extracts SET requested_at = clock_timestamp() - interval '8 days'`
    await database.sql`UPDATE replays.replay_files SET created_at = clock_timestamp() - interval '8 days'`
    await cleanupReplayFiles(deps, new Date())

    expect(deps.objectStore.keys()).toEqual([])
  })

  test('the queue inspection ages waiting extracts like uploads', async () => {
    await requested()
    await database.sql`UPDATE replays.jobs SET created_at = clock_timestamp() - interval '10 minutes'`

    const inspection = await inspectReplayQueue(database.sql)

    expect(inspection.oldestPendingAgeMs).toBeGreaterThanOrEqual(10 * 60 * 1000)
  })
})

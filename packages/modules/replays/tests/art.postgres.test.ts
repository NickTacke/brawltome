import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'bun:test'
import { randomUUID } from 'node:crypto'
import type { Accounts } from '@brawltome/accounts'
import type { TransactionSql } from '@brawltome/foundation'
import type { TestDatabase } from '@brawltome/foundation/testing'
import { createTestDatabase, silentLogger } from '@brawltome/foundation/testing'
import type { ClaimedArtJob } from '../art'
import { claimArtJob, failArtJob, missingArtFiles, readArtFile, releaseArtJob } from '../art'
import { completeArtJob, completePackedArtJob } from '../art-complete'
import { queueArtJob, queueMatchArt, queueWarmJob } from '../art-queue'
import { artFor, peekParseArt, readParseArt, readPublicParseArt } from '../art-read'
import { storeArtFile } from '../art-upload'
import { queueExtract } from '../extracts'
import type { WorkerReport } from '../jobs'
import { claimJob, completeJob } from '../jobs'
import type { StoredMatchRow } from '../match-row'
import { findMatchRow } from '../match-row'
import type { ReplaysDeps } from '../model'
import { inspectReplayQueue } from '../queue-inspection'
import { getMatch } from '../reads'
import { storeReplayFile } from '../replay-files'
import { uploadReplays } from '../upload'
import { noteWorkerReport } from '../worker-report'
import { fakeArtExport, fakePackedExport, packOf } from './fixtures/art'
import { makeArtLine, makeLine } from './fixtures/lines'
import { fakeReplay } from './fixtures/replays'
import { createMemoryObjectStore, replaysTestModules, storeParsedMatch } from './testing'

const connectionString = process.env.DATABASE_URL
const report: WorkerReport = { build: 'dev-1', patches: ['11.00'], artFormat: null }

type MemoryStore = ReturnType<typeof createMemoryObjectStore>

// these tests are about art, so no map has a picture
const noPictures = async () => new Map<string, string>()

const artBaseUrl = 'https://art.brawltome.app'
const artHosts = { files: artBaseUrl, packs: 'https://api.brawltome.app/match-art' }

describe.skipIf(!connectionString)('art jobs', () => {
  let database: TestDatabase
  let deps: ReplaysDeps & { objectStore: MemoryStore; artStore: MemoryStore }
  let earlierWarmJobId: string

  beforeAll(async () => {
    database = await createTestDatabase({ label: 'replays_art', modules: replaysTestModules })
  }, 20_000)

  afterAll(async () => {
    await database?.drop()
  }, 20_000)

  beforeEach(async () => {
    await database.sql`
      TRUNCATE replays.art_jobs, replays.art_files, replays.map_files, replays.art_formats, replays.jobs,
        replays.match_uploads, replays.match_players, replays.matches, replays.uploads, replays.extracts, replays.replay_files,
        replays.worker_reports, replays.builds
    `

    // the worker already ran 11.00 and dev-1, and 11.00 was warmed, so claims queue no warm job or re-parse unless a
    // test says so
    await database.sql`INSERT INTO replays.worker_reports (patch) VALUES ('11.00')`
    await database.sql`INSERT INTO replays.builds (build) VALUES ('dev-1')`

    const [warmed] = await database.sql<Array<{ id: string }>>`
      INSERT INTO replays.art_jobs (kind, patch, status) VALUES ('warm', '11.00', 'completed') RETURNING id
    `

    earlierWarmJobId = warmed?.id

    // the longest waiting job just had its turn, so claims take the newest match unless a test says so
    await database.sql`UPDATE replays.maintenance SET last_run_at = clock_timestamp()`

    deps = {
      database,
      objectStore: createMemoryObjectStore(),
      artStore: createMemoryObjectStore(),
      accounts: {} as Accounts,
      logger: silentLogger,
    }
  })

  // an operator's upload, parsed by the worker into a stored match
  function parsedMatch(workerReport: WorkerReport = report, line = makeLine()): Promise<string> {
    return storeParsedMatch(deps, workerReport, line)
  }

  // a ranked game the replay api sent, which became a match nobody uploaded and whose art nobody has asked for
  async function apiMatch(replay = fakeReplay()): Promise<string> {
    await storeReplayFile(deps, replay)
    await database.sql.begin((transaction) => queueExtract(deps.objectStore, transaction, replay))

    const claimed = await claimJob(deps, report)

    const outcome = await completeJob(deps, {
      jobId: claimed?.jobId as string,
      leaseToken: claimed?.leaseToken as string,
      line: makeLine(),
    })

    expect(outcome).toBe('completed')

    const [match] = await database.sql<Array<{ id: string }>>`
      SELECT id FROM replays.matches WHERE digest = ${replay.digest}
    `

    return match?.id
  }

  // one whose art somebody asked for
  async function askedApiMatch(): Promise<string> {
    const matchId = await apiMatch()

    await queueArtJob(deps, matchId)

    return matchId
  }

  async function claimedMatchJob(): Promise<ClaimedArtJob> {
    await parsedMatch()

    return (await claimArtJob(deps, report)) as ClaimedArtJob
  }

  async function artOf(matchId: string) {
    const [match] = await database.sql<
      Array<{ state: string; manifestKey: string | null; format: number | null; failure: { code: string } | null }>
    >`
      SELECT art_state AS state, art_manifest_key AS "manifestKey", art_format AS format, art_failure AS failure
      FROM replays.matches WHERE id = ${matchId}
    `

    return match
  }

  function artReadDeps() {
    return { database, artStore: deps.artStore, artHosts }
  }

  async function digestOf(matchId: string): Promise<string> {
    const [match] = await database.sql<Array<{ digest: string }>>`
      SELECT digest FROM replays.matches WHERE id = ${matchId}
    `

    return match?.digest
  }

  async function artJobs() {
    const jobs = await database.sql<Array<{ kind: string; matchId: string | null; patch: string; status: string }>>`
      SELECT kind, match_id AS "matchId", patch, status FROM replays.art_jobs WHERE id <> ${earlierWarmJobId}
      ORDER BY created_at
    `

    return [...jobs]
  }

  async function mapFiles() {
    const maps = await database.sql<Array<{ patch: string; mapId: number; path: string }>>`
      SELECT patch, map_id AS "mapId", path FROM replays.map_files
    `

    return [...maps]
  }

  // the worker's whole art run: ask what's missing, send it, then the manifest
  async function exportArt(claimed: ClaimedArtJob, art = fakeArtExport()) {
    const { jobId, leaseToken } = claimed
    const missing = await missingArtFiles(deps, jobId, leaseToken, [...art.files.keys()])

    for (const path of missing === 'lease-lost' ? [] : missing) {
      const stored = await storeArtFile(deps, jobId, leaseToken, path, art.files.get(path) as Uint8Array)

      expect(stored).toEqual({ status: 'stored' })
    }

    return completeArtJob(deps, jobId, leaseToken, {
      manifest: art.manifest,
      maps: [{ patch: '11.00', mapId: 136, path: art.mapPath }],
      artFormat: 3,
    })
  }

  // the same run by a worker that packs the match's own files
  async function exportPackedArt(claimed: ClaimedArtJob, art = fakePackedExport()) {
    const { jobId, leaseToken } = claimed

    for (const [path, bytes] of art.shared) {
      const stored = await storeArtFile(deps, jobId, leaseToken, path, bytes)

      expect(['stored', 'exists']).toContain(stored.status)
    }

    return completePackedArtJob(deps, jobId, leaseToken, {
      pack: art.pack,
      maps: [{ patch: '11.00', mapId: 136, path: art.mapPath }],
      artFormat: 4,
    })
  }

  test('completing a parse job queues one art job and marks the match queued', async () => {
    const matchId = await parsedMatch()

    expect(await artJobs()).toEqual([{ kind: 'match', matchId, patch: '11.00', status: 'pending' }])
    expect((await artOf(matchId))?.state).toBe('queued')
  })

  test('without an art store a parse queues no art job', async () => {
    deps = { ...deps, artStore: null as unknown as MemoryStore }

    const matchId = await parsedMatch()

    expect(await artJobs()).toEqual([])
    expect((await artOf(matchId))?.state).toBe('none')
  })

  test('a parse of a line without a timeline queues no art job and leaves its art none', async () => {
    const matchId = await parsedMatch(report, makeLine({ queue: 'custom' }))

    expect(await artJobs()).toEqual([])
    expect((await artOf(matchId))?.state).toBe('none')
  })

  test('an uploaded custom room with a timeline gets its art like any other match', async () => {
    const matchId = await parsedMatch(report, makeLine({ queue: 'custom', hasTimeline: true }))

    expect(await artJobs()).toHaveLength(1)
    expect((await artOf(matchId))?.state).toBe('queued')
  })

  test('a ranked game the replay api sent has no art queued by its parse', async () => {
    const matchId = await apiMatch()

    expect(await artJobs()).toEqual([])
    expect((await artOf(matchId))?.state).toBe('none')
  })

  test('uploading a file the replay api sent before queues the art of its match, once', async () => {
    const replay = fakeReplay()
    const matchId = await apiMatch(replay)

    const upload = async () => {
      const accountId = randomUUID()

      await database.sql`INSERT INTO accounts.users (id) VALUES (${accountId})`

      return uploadReplays(deps, {
        accountId,
        isOperator: true,
        files: [new File([new Uint8Array(replay.bytes)], 'a')],
      })
    }

    expect(await artJobs()).toEqual([])
    expect(await upload()).toMatchObject([{ status: 'done', matchId }])
    expect(await artJobs()).toEqual([{ kind: 'match', matchId, patch: '11.00', status: 'pending' }])

    const claimed = (await claimArtJob(deps, report)) as ClaimedArtJob

    expect(await exportArt(claimed)).toBe('completed')
    expect(await upload()).toMatchObject([{ status: 'done', matchId }])
    expect((await artJobs()).map((job) => job.status)).toEqual(['completed'])
  })

  // a new build reading the match's file again, which gives this line
  async function reread(matchId: string, line: string): Promise<void> {
    await database.sql`INSERT INTO replays.jobs (digest, kind) VALUES (${await digestOf(matchId)}, 'reparse')`

    const claimed = await claimJob(deps, report)

    const outcome = await completeJob(deps, {
      jobId: claimed?.jobId as string,
      leaseToken: claimed?.leaseToken as string,
      line,
    })

    expect(outcome).toBe('completed')
  }

  // runs the first time the match's line is read, as a re-parse does before it keeps the new line. an art claim reads it
  // too, so later reads pass through
  async function onOldLineRead(matchId: string, run: () => Promise<void>): Promise<void> {
    const [match] = await database.sql<Array<{ timelineKey: string }>>`
      SELECT timeline_key AS "timelineKey" FROM replays.matches WHERE id = ${matchId}
    `

    const readObject = deps.objectStore.get
    let hasRun = false

    deps.objectStore.get = async (key) => {
      const object = await readObject(key)

      if (key === match?.timelineKey && !hasRun) {
        hasRun = true
        await run()
      }

      return object
    }
  }

  async function activeArtJobs() {
    return (await artJobs()).filter((job) => job.status === 'pending' || job.status === 'processing')
  }

  const withSounds = makeArtLine((_, timeline) => {
    timeline.sounds = [[600, 'Hit_Axe']]
  })

  const withOtherSkin = makeArtLine((line) => {
    line.match.players[0] = { ...line.match.players[0], look: { skin: { id: 9, name: 'Other' } } }
  })

  test('a re-parse draws the art again of a replay api match somebody asked art of', async () => {
    const replay = fakeReplay()
    const matchId = await apiMatch(replay)

    await readParseArt(artReadDeps(), replay.digest)

    expect(await exportArt((await claimArtJob(deps, report)) as ClaimedArtJob)).toBe('completed')

    await reread(matchId, withOtherSkin)

    expect(await activeArtJobs()).toEqual([{ kind: 'match', matchId, patch: '11.00', status: 'pending' }])
  })

  test('a re-parse whose line only adds sounds keeps the drawn art and queues none', async () => {
    const matchId = await parsedMatch(report, makeArtLine())

    expect(await exportArt((await claimArtJob(deps, report)) as ClaimedArtJob)).toBe('completed')

    const drawn = await artOf(matchId)

    await reread(matchId, withSounds)

    expect(drawn?.state).toBe('ready')
    expect(await artOf(matchId)).toEqual(drawn)
    expect(deps.artStore.keys()).toContain(drawn?.manifestKey as string)
    expect(await activeArtJobs()).toEqual([])
  })

  test('a re-parse whose line changes a look draws the art again', async () => {
    const matchId = await parsedMatch(report, makeArtLine())

    expect(await exportArt((await claimArtJob(deps, report)) as ClaimedArtJob)).toBe('completed')

    await reread(matchId, withOtherSkin)

    expect((await artOf(matchId))?.state).toBe('queued')
    expect(await activeArtJobs()).toEqual([{ kind: 'match', matchId, patch: '11.00', status: 'pending' }])
  })

  test('a re-parse draws failed art again, whatever its line changes', async () => {
    const matchId = await parsedMatch(report, makeArtLine())
    const claimed = (await claimArtJob(deps, report)) as ClaimedArtJob

    await failArtJob(deps, claimed.jobId, claimed.leaseToken, { code: 'export-failed', message: 'failed for the test' })
    await reread(matchId, withSounds)

    expect((await artOf(matchId))?.state).toBe('queued')
    expect(await activeArtJobs()).toEqual([{ kind: 'match', matchId, patch: '11.00', status: 'pending' }])
  })

  test('a re-parse draws art again that failed while it read the old line', async () => {
    const matchId = await parsedMatch(report, makeArtLine())

    expect(await exportArt((await claimArtJob(deps, report)) as ClaimedArtJob)).toBe('completed')

    // a job for a new art format is queued, claimed and fails for good meanwhile
    await onOldLineRead(matchId, async () => {
      await noteWorkerReport(deps, { ...report, artFormat: 4 })

      const claimed = (await claimArtJob(deps, report)) as ClaimedArtJob

      await failArtJob(deps, claimed.jobId, claimed.leaseToken, { code: 'export-failed', message: 'for the test' })
      expect((await artOf(matchId))?.state).toBe('failed')
    })

    await reread(matchId, withSounds)

    expect((await artOf(matchId))?.state).toBe('queued')
    expect(await activeArtJobs()).toEqual([{ kind: 'match', matchId, patch: '11.00', status: 'pending' }])
  })

  test('a re-parse leaves art that is still queued to its job, whatever its line changes', async () => {
    const matchId = await parsedMatch(report, makeArtLine())

    await reread(matchId, withSounds)

    expect((await artOf(matchId))?.state).toBe('queued')
    expect(await activeArtJobs()).toEqual([{ kind: 'match', matchId, patch: '11.00', status: 'pending' }])
  })

  test('a re-parse draws the art again when the line it was drawn from is gone', async () => {
    const matchId = await parsedMatch(report, makeArtLine())

    expect(await exportArt((await claimArtJob(deps, report)) as ClaimedArtJob)).toBe('completed')

    const [match] = await database.sql<Array<{ timelineKey: string }>>`
      SELECT timeline_key AS "timelineKey" FROM replays.matches WHERE id = ${matchId}
    `

    await deps.objectStore.delete(match?.timelineKey)
    await reread(matchId, withSounds)

    expect(await activeArtJobs()).toEqual([{ kind: 'match', matchId, patch: '11.00', status: 'pending' }])
  })

  test('peeking at the art of a match nobody asked art of answers null and queues nothing', async () => {
    const digest = await digestOf(await apiMatch())

    expect(await peekParseArt(artReadDeps(), digest)).toBeNull()
    expect(await artJobs()).toEqual([])
  })

  test('peeking answers what a read does once the art was asked for', async () => {
    const digest = await digestOf(await apiMatch())
    const asked = await readParseArt(artReadDeps(), digest)
    const peeked = await peekParseArt(artReadDeps(), digest)

    expect(asked).toMatchObject({ state: 'queued' })
    expect<unknown>(peeked).toEqual(asked)
  })

  // published clients ask for the art on null, so a match that never gets any has to say none
  test('peeking answers none where there is nothing to draw', async () => {
    const none = { state: 'none' as const, manifestUrl: null, baseUrl: null }
    const customRoom = await digestOf(await parsedMatch(report, makeLine({ queue: 'custom' })))
    const drawable = await digestOf(await apiMatch())

    expect(await peekParseArt(artReadDeps(), customRoom)).toEqual(none)
    expect(await peekParseArt(artReadDeps(), fakeReplay().digest)).toEqual(none)
    expect(await peekParseArt({ database, artStore: null, artHosts: null }, drawable)).toEqual(none)
  })

  test('a match nobody uploaded or opened has its art queued by the first visit', async () => {
    const matchId = await apiMatch()

    expect(await artJobs()).toEqual([])

    const match = await getMatch({ ...deps, artHosts: null, mapPictures: noPictures }, matchId)

    expect(match?.art.state).toBe('queued')
    expect(await artJobs()).toEqual([{ kind: 'match', matchId, patch: '11.00', status: 'pending' }])
  })

  test('two visits opening a match nobody uploaded both read its art as queued', async () => {
    const matchId = await apiMatch()
    const readDeps = { ...deps, artHosts: null, mapPictures: noPictures }

    const visits = await Promise.all([getMatch(readDeps, matchId), getMatch(readDeps, matchId)])

    expect(visits.map((visit) => visit?.art.state)).toEqual(['queued', 'queued'])
    expect((await artJobs()).length).toBe(1)
  })

  test('the first read of the art of a parse queues it, the next does not', async () => {
    const matchId = await apiMatch()
    const digest = await digestOf(matchId)

    const first = await readParseArt(artReadDeps(), digest)
    const second = await readParseArt(artReadDeps(), digest)

    expect(first).toEqual({ state: 'queued', manifestUrl: null, baseUrl: artBaseUrl })
    expect(second).toEqual(first)
    expect(await artJobs()).toEqual([{ kind: 'match', matchId, patch: '11.00', status: 'pending' }])
  })

  test('two reads of one parse at once queue the art once and both see it queued', async () => {
    const digest = await digestOf(await apiMatch())

    const reads = await Promise.all([readParseArt(artReadDeps(), digest), readParseArt(artReadDeps(), digest)])

    expect(reads).toMatchObject([{ state: 'queued' }, { state: 'queued' }])
    expect((await artJobs()).length).toBe(1)
  })

  test('a parse whose match has no timeline reads as none with no addresses', async () => {
    const digest = await digestOf(await parsedMatch(report, makeLine({ queue: 'custom' })))

    expect(await readParseArt(artReadDeps(), digest)).toEqual({
      state: 'none',
      manifestUrl: null,
      baseUrl: null,
    })

    expect(await artJobs()).toEqual([])
  })

  test('a parse whose export failed reads as failed', async () => {
    const digest = await digestOf(await apiMatch())

    await readParseArt(artReadDeps(), digest)

    const claimed = (await claimArtJob(deps, report)) as ClaimedArtJob

    await failArtJob(deps, claimed.jobId, claimed.leaseToken, {
      code: 'no-animations',
      message: 'the line has no timeline.animations',
    })

    expect(await readParseArt(artReadDeps(), digest)).toEqual({
      state: 'failed',
      manifestUrl: null,
      baseUrl: artBaseUrl,
    })
  })

  test('a parse queued again still points at the manifest of the export before it', async () => {
    const matchId = await apiMatch()
    const digest = await digestOf(matchId)

    await readParseArt(artReadDeps(), digest)

    const claimed = (await claimArtJob(deps, report)) as ClaimedArtJob

    expect(await exportArt(claimed)).toBe('completed')

    const manifestUrl = `${artBaseUrl}/matches/${matchId}/dev-1-${claimed.leaseToken}/manifest.json`

    expect(await readParseArt(artReadDeps(), digest)).toEqual({ state: 'ready', manifestUrl, baseUrl: artBaseUrl })

    await queueArtJob(deps, matchId)

    expect(await readParseArt(artReadDeps(), digest)).toEqual({ state: 'queued', manifestUrl, baseUrl: artBaseUrl })
  })

  // the reference tells partners that a resend starts no new export, so a failed match stays failed
  test('sending a file again starts no new export for the match it already became', async () => {
    const replay = fakeReplay()

    await storeReplayFile(deps, replay)
    await database.sql.begin((transaction) => queueExtract(deps.objectStore, transaction, replay))

    const claimed = await claimJob(deps, report)

    await completeJob(deps, {
      jobId: claimed?.jobId as string,
      leaseToken: claimed?.leaseToken as string,
      line: makeLine(),
    })

    await readParseArt(artReadDeps(), replay.digest)

    const artJob = (await claimArtJob(deps, report)) as ClaimedArtJob

    await failArtJob(deps, artJob.jobId, artJob.leaseToken, { code: 'no-animations', message: 'no animations' })

    await database.sql.begin((transaction) => queueExtract(deps.objectStore, transaction, replay))

    expect(await readParseArt(artReadDeps(), replay.digest)).toMatchObject({ state: 'failed' })
    expect((await artJobs()).filter((job) => job.status === 'pending')).toEqual([])
  })

  test('the art queue is as old as the match that has waited longest for its art', async () => {
    const matchId = await apiMatch()

    await database.sql`
      INSERT INTO replays.art_jobs (kind, match_id, patch, created_at)
      VALUES ('match', ${matchId}, '11.00', clock_timestamp() - interval '2 hours')
    `

    expect((await inspectReplayQueue(database.sql)).oldestArtPendingAgeMs).toBeGreaterThanOrEqual(2 * 60 * 60 * 1000)
  })

  test('a match whose worker died ages the art queue too', async () => {
    const matchId = await apiMatch()

    await database.sql`
      INSERT INTO replays.art_jobs (kind, match_id, patch, status, lease_token, lease_expires_at, created_at)
      VALUES ('match', ${matchId}, '11.00', 'processing', ${randomUUID()}, clock_timestamp() - interval '1 minute',
        clock_timestamp() - interval '2 hours')
    `

    expect((await inspectReplayQueue(database.sql)).oldestArtPendingAgeMs).toBeGreaterThanOrEqual(2 * 60 * 60 * 1000)
  })

  test('a match being drawn does not age the art queue', async () => {
    const matchId = await apiMatch()

    await database.sql`
      INSERT INTO replays.art_jobs (kind, match_id, patch, status, lease_token, lease_expires_at, created_at)
      VALUES ('match', ${matchId}, '11.00', 'processing', ${randomUUID()}, clock_timestamp() + interval '5 minutes',
        clock_timestamp() - interval '2 hours')
    `

    expect((await inspectReplayQueue(database.sql)).oldestArtPendingAgeMs).toBe(0)
  })

  test('background art jobs do not age the art queue', async () => {
    await database.sql`
      INSERT INTO replays.art_jobs (kind, patch, created_at) VALUES ('predraw', '11.00', clock_timestamp() - interval '3 hours')
    `

    expect((await inspectReplayQueue(database.sql)).oldestArtPendingAgeMs).toBe(0)
  })

  describe('art jobs that failed for good', () => {
    const failedArtJob = (
      job: { kind: 'match' | 'warm' | 'predraw'; matchId?: string },
      code: string,
      daysAgo: number,
    ) => database.sql`
      INSERT INTO replays.art_jobs (kind, match_id, patch, status, failure, created_at, updated_at)
      VALUES (${job.kind}, ${job.matchId ?? null}, '11.00', 'failed',
        ${JSON.stringify({ code, message: 'x' })}::text::jsonb,
        clock_timestamp() - ${daysAgo} * interval '1 day', clock_timestamp() - ${daysAgo} * interval '1 day')
    `

    const failedArtJobs = async () => (await inspectReplayQueue(database.sql)).failedArtJobs

    test('are counted by kind for a day', async () => {
      const matchId = await apiMatch()

      await failedArtJob({ kind: 'match', matchId }, 'worker-error', 0.5)
      await failedArtJob({ kind: 'predraw' }, 'export-failed', 0.5)
      await failedArtJob({ kind: 'warm' }, 'export-failed', 1.5)

      expect(await failedArtJobs()).toEqual({ match: 1, warm: 0, predraw: 1 })
    })

    test('stop counting once a later job replaces them', async () => {
      await failedArtJob({ kind: 'predraw' }, 'export-failed', 0.5)
      await database.sql`INSERT INTO replays.art_jobs (kind, patch) VALUES ('predraw', '11.01')`

      expect(await failedArtJobs()).toEqual({ match: 0, warm: 0, predraw: 1 })

      await database.sql`INSERT INTO replays.art_jobs (kind, patch) VALUES ('predraw', '11.00')`

      expect(await failedArtJobs()).toEqual({ match: 0, warm: 0, predraw: 0 })
    })

    test('leave out a match without animations, which nobody can draw', async () => {
      await failedArtJob({ kind: 'match', matchId: await apiMatch() }, 'no-animations', 0.5)

      expect(await failedArtJobs()).toEqual({ match: 0, warm: 0, predraw: 0 })
    })
  })

  test('a parse whose file became no match has no art and no addresses', async () => {
    expect(await readParseArt(artReadDeps(), fakeReplay().digest)).toEqual({
      state: 'none',
      manifestUrl: null,
      baseUrl: null,
    })
  })

  test('a process without an art bucket reads a parse as none and queues nothing', async () => {
    const digest = await digestOf(await apiMatch())

    expect(await readParseArt({ database, artStore: null, artHosts: null }, digest)).toEqual({
      state: 'none',
      manifestUrl: null,
      baseUrl: null,
    })

    expect(await artJobs()).toEqual([])
  })

  test('a process without an art bucket reads a parse with exported art as none', async () => {
    const digest = await digestOf(await parsedMatch())
    const claimed = (await claimArtJob(deps, report)) as ClaimedArtJob

    expect(await exportArt(claimed)).toBe('completed')
    expect(await readParseArt(artReadDeps(), digest)).toMatchObject({ state: 'ready' })

    expect(await readParseArt({ database, artStore: null, artHosts: null }, digest)).toEqual({
      state: 'none',
      manifestUrl: null,
      baseUrl: null,
    })
  })

  test('a re-parse of a match nobody waits on queues no art', async () => {
    const matchId = await apiMatch()

    const [match] = await database.sql<Array<{ digest: string }>>`
      SELECT digest FROM replays.matches WHERE id = ${matchId}
    `

    await database.sql`INSERT INTO replays.jobs (digest, kind) VALUES (${match?.digest}, 'reparse')`

    const claimed = await claimJob(deps, report)

    await completeJob(deps, {
      jobId: claimed?.jobId as string,
      leaseToken: claimed?.leaseToken as string,
      line: makeLine(),
    })

    expect(await artJobs()).toEqual([])
  })

  test('queueing art for a match without a timeline does nothing', async () => {
    const matchId = await parsedMatch(report, makeLine({ queue: 'custom' }))

    await queueArtJob(deps, matchId)

    expect(await artJobs()).toEqual([])
    expect((await artOf(matchId))?.state).toBe('none')
  })

  test('a claim hands out the match line, gzipped as stored', async () => {
    const matchId = await parsedMatch()
    const claimed = await claimArtJob(deps, report)

    expect(claimed).toMatchObject({ kind: 'match', patch: '11.00', matchId })

    const line = JSON.parse(new TextDecoder().decode(Bun.gunzipSync(new Uint8Array(claimed?.line as Uint8Array))))

    expect(line.match.map.id).toBe(136)
  })

  test('claim, missing, store and complete make the art ready with its manifest', async () => {
    const matchId = await parsedMatch()
    const claimed = (await claimArtJob(deps, report)) as ClaimedArtJob
    const art = fakeArtExport()

    expect(await exportArt(claimed, art)).toBe('completed')

    const manifestKey = `matches/${matchId}/dev-1-${claimed.leaseToken}/manifest.json`

    expect(await artOf(matchId)).toEqual({ state: 'ready', manifestKey, format: 3, failure: null })

    expect(JSON.parse(new TextDecoder().decode((await deps.artStore.get(manifestKey)) as Uint8Array))).toEqual(
      art.manifest,
    )

    expect(deps.artStore.keys()).toEqual([...art.files.keys(), manifestKey].sort())

    expect(await mapFiles()).toEqual([{ patch: '11.00', mapId: 136, path: art.mapPath }])
    expect((await artJobs())[0]?.status).toBe('completed')
  })

  test('a packed export stores one object for the match beside the files others share', async () => {
    const matchId = await apiMatch()
    const digest = await digestOf(matchId)

    await readParseArt(artReadDeps(), digest)

    const claimed = (await claimArtJob(deps, report)) as ClaimedArtJob
    const art = fakePackedExport()

    expect(await exportPackedArt(claimed, art)).toBe('completed')

    const attempt = `${matchId}/dev-1-${claimed.leaseToken}`
    const packKey = `matches/${attempt}/art.pack`

    expect(await artOf(matchId)).toEqual({ state: 'ready', manifestKey: packKey, format: 4, failure: null })
    expect(deps.artStore.keys()).toEqual([...art.shared.keys(), packKey].sort())
    expect(await mapFiles()).toEqual([{ patch: '11.00', mapId: 136, path: art.mapPath }])

    expect(await readParseArt(artReadDeps(), digest)).toEqual({
      state: 'ready',
      manifestUrl: `${artHosts.packs}/${attempt}/manifest.json`,
      baseUrl: `${artHosts.packs}/${attempt}/`,
    })
  })

  test('a packed export replaces the manifest before it, and the next one its pack', async () => {
    const matchId = await parsedMatch()

    await exportArt((await claimArtJob(deps, report)) as ClaimedArtJob)
    const attempts: string[] = []

    for (const _ of [1, 2]) {
      await queueArtJob(deps, matchId)

      const claimed = (await claimArtJob(deps, report)) as ClaimedArtJob

      expect(await exportPackedArt(claimed)).toBe('completed')
      attempts.push(claimed.leaseToken)
    }

    const own = deps.artStore.keys().filter((key) => key.startsWith('matches/'))

    expect(own).toEqual([`matches/${matchId}/dev-1-${attempts[1]}/art.pack`])
  })

  test('a pack that is broken, or whose manifest names a file nobody holds, fails the job and stores nothing', async () => {
    const { manifest, own } = fakePackedExport()
    const manifestFile: [string, Uint8Array] = ['manifest.json', new TextEncoder().encode(JSON.stringify(manifest))]
    const withoutGroups = [...own].filter(([path]) => !path.startsWith('art/'))

    for (const pack of [new Uint8Array(10), packOf([manifestFile, ...withoutGroups])]) {
      const matchId = await parsedMatch()
      const claimed = (await claimArtJob(deps, report)) as ClaimedArtJob

      expect(await exportPackedArt(claimed, { ...fakePackedExport(), pack })).toBe('failed')
      expect(await artOf(matchId)).toMatchObject({ state: 'failed', failure: { code: 'export-failed' } })
    }

    expect(deps.artStore.keys().filter((key) => key.startsWith('matches/'))).toEqual([])
  })

  test('a packed art group naming a sheet the bucket lacks fails the job', async () => {
    const matchId = await parsedMatch()
    const claimed = (await claimArtJob(deps, report)) as ClaimedArtJob
    const art = fakePackedExport()
    const [cutGroup = ''] = [...art.own.keys()].filter((path) => path.startsWith('art/'))
    const group = { format: 4, sheets: [{ src: 'sheets/ffffffffffffffff.webp' }] }
    const manifest = new TextEncoder().encode(JSON.stringify(art.manifest))
    const own = new Map([...art.own, [cutGroup, new TextEncoder().encode(JSON.stringify(group))] as const])

    expect(await exportPackedArt(claimed, { ...art, pack: packOf([['manifest.json', manifest], ...own]) })).toBe(
      'failed',
    )

    expect((await artOf(matchId))?.failure?.code).toBe('export-failed')
  })

  test('a pack from an attempt that lost its lease, or for a warm job, is not stored', async () => {
    const claimed = await claimedMatchJob()

    await database.sql`
      UPDATE replays.art_jobs SET lease_expires_at = clock_timestamp() - interval '1 second' WHERE id = ${claimed.jobId}
    `

    const { pack } = fakePackedExport()
    const result = { pack, maps: [], artFormat: 4 }

    expect(await completePackedArtJob(deps, claimed.jobId, claimed.leaseToken, result)).toBe('lease-lost')

    await queueWarmJob(deps, '11.00')

    const warm = (await claimArtJob(deps, report)) as ClaimedArtJob

    expect(warm.kind).toBe('warm')
    expect(await completePackedArtJob(deps, warm.jobId, warm.leaseToken, result)).toBe('failed')
    expect(deps.artStore.keys()).toEqual([])
  })

  test('a manifest key fits for the longest build a worker may report', async () => {
    const longBuild = { ...report, build: 'b'.repeat(64) }
    const matchId = await parsedMatch(longBuild)
    const claimed = (await claimArtJob(deps, longBuild)) as ClaimedArtJob

    expect(await exportArt(claimed)).toBe('completed')
    expect((await artOf(matchId))?.manifestKey).toContain(longBuild.build)
  })

  test('a later export replaces the manifest and deletes the one before', async () => {
    const matchId = await parsedMatch()
    const first = (await claimArtJob(deps, report)) as ClaimedArtJob

    await exportArt(first)
    await queueArtJob(deps, matchId)

    const second = (await claimArtJob(deps, report)) as ClaimedArtJob

    expect(await exportArt(second)).toBe('completed')

    const manifests = deps.artStore.keys().filter((key) => key.startsWith('matches/'))

    expect(manifests).toEqual([`matches/${matchId}/dev-1-${second.leaseToken}/manifest.json`])
    expect((await artOf(matchId))?.manifestKey).toBe(manifests[0])
  })

  test('an attempt that stalls past its lease never replaces the manifest of the one after it', async () => {
    const matchId = await parsedMatch()
    const stalled = (await claimArtJob(deps, report)) as ClaimedArtJob
    const art = fakeArtExport()

    for (const [path, bytes] of art.files) {
      await storeArtFile(deps, stalled.jobId, stalled.leaseToken, path, bytes)
    }

    // the stalled attempt's manifest write waits until the attempt after it has finished
    const stalling = stallingArtStore()
    const stallingDeps = { ...deps, artStore: stalling.store }
    const result = { manifest: art.manifest, maps: [], artFormat: 3 }
    const stalledAnswer = completeArtJob(stallingDeps, stalled.jobId, stalled.leaseToken, result)

    await stalling.writeStarted

    await database.sql`
      UPDATE replays.art_jobs SET lease_expires_at = clock_timestamp() - interval '1 second' WHERE id = ${stalled.jobId}
    `

    const next = (await claimArtJob(deps, report)) as ClaimedArtJob

    expect(await completeArtJob(deps, next.jobId, next.leaseToken, result)).toBe('completed')

    stalling.letWritesFinish()

    expect(await stalledAnswer).toBe('lease-lost')

    const nextKey = `matches/${matchId}/dev-1-${next.leaseToken}/manifest.json`

    expect((await artOf(matchId))?.manifestKey).toBe(nextKey)
    expect(deps.artStore.keys().filter((key) => key.startsWith('matches/'))).toEqual([nextKey])
  })

  test('an export that finishes in a format older than one reported while it ran runs again', async () => {
    const matchId = await parsedMatch()

    await noteWorkerReport(deps, { ...report, artFormat: 3 })

    const claimed = (await claimArtJob(deps, report)) as ClaimedArtJob

    // the format arrives while the job runs, so the format re-queue passes this match by
    await noteWorkerReport(deps, { ...report, artFormat: 4 })

    expect(await exportArt(claimed)).toBe('completed')

    expect(await artOf(matchId)).toMatchObject({
      state: 'queued',
      format: 3,
      manifestKey: `matches/${matchId}/dev-1-${claimed.leaseToken}/manifest.json`,
    })

    expect((await claimArtJob(deps, report))?.matchId).toBe(matchId)
  })

  test('a worker rolled back to an older format exports each match once', async () => {
    const matchId = await parsedMatch()
    const first = (await claimArtJob(deps, report)) as ClaimedArtJob

    // format 4 is reported once while the job runs, then the worker goes back to 3
    await noteWorkerReport(deps, { ...report, artFormat: 4 })
    await noteWorkerReport(deps, { ...report, artFormat: 3 })

    expect(await exportArt(first)).toBe('completed')
    expect((await artOf(matchId))?.state).toBe('queued')

    expect(await exportArt((await claimArtJob(deps, report)) as ClaimedArtJob)).toBe('completed')
    expect(await artOf(matchId)).toMatchObject({ state: 'ready', format: 3 })
    expect(await claimArtJob(deps, report)).toBeNull()
  })

  test('an export in the newest format reported stays ready', async () => {
    const matchId = await parsedMatch()

    await noteWorkerReport(deps, { ...report, artFormat: 3 })

    expect(await exportArt((await claimArtJob(deps, report)) as ClaimedArtJob)).toBe('completed')
    expect((await artOf(matchId))?.state).toBe('ready')
    expect(await claimArtJob(deps, report)).toBeNull()
  })

  test('two overlapping completions of one attempt keep the manifest they published', async () => {
    const matchId = await parsedMatch()
    const claimed = (await claimArtJob(deps, report)) as ClaimedArtJob
    const art = fakeArtExport()

    for (const [path, bytes] of art.files) {
      await storeArtFile(deps, claimed.jobId, claimed.leaseToken, path, bytes)
    }

    const result = { manifest: art.manifest, maps: [], artFormat: 3 }
    const stalling = stallingArtStore()

    const stalledCompletion = completeArtJob(
      { ...deps, artStore: stalling.store },
      claimed.jobId,
      claimed.leaseToken,
      result,
    )

    await stalling.writeStarted

    expect(await completeArtJob(deps, claimed.jobId, claimed.leaseToken, result)).toBe('completed')

    stalling.letWritesFinish()

    expect(await stalledCompletion).toBe('lease-lost')

    const manifestKey = `matches/${matchId}/dev-1-${claimed.leaseToken}/manifest.json`

    expect(await artOf(matchId)).toMatchObject({ state: 'ready', manifestKey })
    expect(deps.artStore.keys()).toContain(manifestKey)
  })

  test('only files the art bucket lacks are asked for', async () => {
    await exportArt(await claimedMatchJob())

    const second = await claimedMatchJob()
    const again = fakeArtExport()
    const newSheet = fakeArtExport('two').manifest.sheetOrder[0]

    const missing = await missingArtFiles(deps, second.jobId, second.leaseToken, [...again.files.keys(), newSheet])

    expect(missing).toEqual([newSheet])
  })

  test('a manifest naming a file the bucket lacks fails the job and stores nothing', async () => {
    const matchId = await parsedMatch()
    const claimed = (await claimArtJob(deps, report)) as ClaimedArtJob
    const art = fakeArtExport()
    const [skipped] = art.files.keys()

    for (const [path, bytes] of art.files) {
      if (path !== skipped) {
        await storeArtFile(deps, claimed.jobId, claimed.leaseToken, path, bytes)
      }
    }

    const outcome = await completeArtJob(deps, claimed.jobId, claimed.leaseToken, {
      manifest: art.manifest,
      maps: [{ patch: '11.00', mapId: 136, path: art.mapPath }],
      artFormat: 3,
    })

    expect(outcome).toBe('failed')
    expect(deps.artStore.keys().filter((key) => key.startsWith('matches/'))).toEqual([])
    expect(await mapFiles()).toEqual([])
    expect((await artOf(matchId))?.state).toBe('failed')
  })

  test('a map file naming a sheet the bucket lacks is refused, and stored once the sheet is', async () => {
    const claimed = await claimedMatchJob()
    const art = fakeArtExport()

    const upload = (path: string) =>
      storeArtFile(deps, claimed.jobId, claimed.leaseToken, path, art.files.get(path) as Uint8Array)

    const [background, platform] = [...art.files.keys()].filter((path) => path.startsWith('sheets/')) as [
      string,
      string,
    ]

    await upload(background)

    expect(await upload(art.mapPath)).toEqual({
      status: 'rejected',
      reason: `${art.mapPath} names sheets the art bucket lacks (1), such as ${platform}`,
    })

    expect(deps.artStore.keys()).not.toContain(art.mapPath)

    await upload(platform)

    expect(await upload(art.mapPath)).toEqual({ status: 'stored' })
  })

  test('a manifest of another format fails the job', async () => {
    const claimed = await claimedMatchJob()
    const art = fakeArtExport()

    for (const [path, bytes] of art.files) {
      await storeArtFile(deps, claimed.jobId, claimed.leaseToken, path, bytes)
    }

    const outcome = await completeArtJob(deps, claimed.jobId, claimed.leaseToken, {
      manifest: { ...art.manifest, format: 2 },
      maps: [],
      artFormat: 3,
    })

    expect(outcome).toBe('failed')
  })

  test('a file that fails its check is rejected and not stored', async () => {
    const claimed = await claimedMatchJob()
    const bytes = new TextEncoder().encode('RIFF\0\0\0\0WEBPlies')

    const stored = await storeArtFile(deps, claimed.jobId, claimed.leaseToken, 'sheets/0123456789abcdef.webp', bytes)

    expect(stored).toMatchObject({ status: 'rejected' })
    expect(deps.artStore.keys()).toEqual([])
    expect(await database.sql`SELECT 1 FROM replays.art_files`).toHaveLength(0)
  })

  test('a file from an attempt that lost its lease is not stored', async () => {
    const claimed = await claimedMatchJob()
    const art = fakeArtExport()
    const [path, bytes] = [...art.files][0]

    await releaseArtJob(deps, claimed.jobId, claimed.leaseToken)

    expect(await storeArtFile(deps, claimed.jobId, claimed.leaseToken, path, bytes)).toEqual({ status: 'lease-lost' })
    expect(deps.artStore.keys()).toEqual([])
  })

  test('a stored art group or map file can be read back, a sheet cannot', async () => {
    await exportArt(await claimedMatchJob())

    const claimed = await claimedMatchJob()
    const art = fakeArtExport()
    const [groupPath, groupBytes] = [...art.files][0]
    const sheetPath = art.manifest.sheetOrder[0]
    const read = (path: string) => readArtFile(deps, claimed.jobId, claimed.leaseToken, path)

    expect(await read(groupPath)).toEqual({ status: 'found', bytes: groupBytes })
    expect(await read(art.mapPath)).toEqual({ status: 'found', bytes: art.files.get(art.mapPath) as Uint8Array })
    expect(await read(sheetPath)).toMatchObject({ status: 'refused' })
    expect(await read(`art/${'f'.repeat(32)}.json`)).toEqual({ status: 'not-found' })
  })

  test('a read from an attempt that lost its lease is refused', async () => {
    const claimed = await claimedMatchJob()

    await releaseArtJob(deps, claimed.jobId, claimed.leaseToken)

    const read = await readArtFile(deps, claimed.jobId, claimed.leaseToken, fakeArtExport().mapPath)

    expect(read).toEqual({ status: 'lease-lost' })
  })

  // two stored matches, each with its art job claimed by its own attempt
  async function twoClaimedJobs(): Promise<[ClaimedArtJob, ClaimedArtJob]> {
    await parsedMatch()
    await parsedMatch()

    const first = (await claimArtJob(deps, report)) as ClaimedArtJob
    const second = (await claimArtJob(deps, report)) as ClaimedArtJob

    return [first, second]
  }

  // an art store whose writes wait until the test lets them finish
  function stallingArtStore() {
    const artStore = deps.artStore
    let letWritesFinish = () => {}

    const writesMayFinish = new Promise<void>((resolve) => {
      letWritesFinish = resolve
    })

    let markWriteStarted = () => {}

    const writeStarted = new Promise<void>((resolve) => {
      markWriteStarted = resolve
    })

    const store = {
      ...artStore,
      put: async (key: string, body: Uint8Array, contentType: string) => {
        markWriteStarted()
        await writesMayFinish
        await artStore.put(key, body, contentType)
      },
    }

    return { store, writeStarted, letWritesFinish: () => letWritesFinish() }
  }

  function failingArtStore() {
    return {
      ...deps.artStore,
      put: async () => {
        throw new Error('connection reset')
      },
    }
  }

  test('of two overlapping uploads of one path, only the first is stored', async () => {
    const [first, second] = await twoClaimedJobs()
    const path = `art/${'c'.repeat(32)}.json`
    const firstBytes = new TextEncoder().encode('{"from":"first"}')
    const stalling = stallingArtStore()

    const firstUpload = storeArtFile(
      { ...deps, artStore: stalling.store },
      first.jobId,
      first.leaseToken,
      path,
      firstBytes,
    )

    await stalling.writeStarted

    const secondBytes = new TextEncoder().encode('{"from":"second"}')

    expect(await storeArtFile(deps, second.jobId, second.leaseToken, path, secondBytes)).toEqual({
      status: 'in-progress',
    })

    expect(await missingArtFiles(deps, second.jobId, second.leaseToken, [path])).toEqual([path])

    stalling.letWritesFinish()

    expect(await firstUpload).toEqual({ status: 'stored' })
    expect(await storeArtFile(deps, second.jobId, second.leaseToken, path, secondBytes)).toEqual({ status: 'exists' })
    expect(await deps.artStore.get(path)).toEqual(firstBytes)
    expect(await missingArtFiles(deps, second.jobId, second.leaseToken, [path])).toEqual([])
  })

  test('an upload left unfinished is taken over once its attempt has lost its lease', async () => {
    const [first, second] = await twoClaimedJobs()
    const path = `maps/${'d'.repeat(32)}.json`
    const bytes = new TextEncoder().encode('{"mapId":136}')

    await expect(
      storeArtFile({ ...deps, artStore: failingArtStore() }, first.jobId, first.leaseToken, path, bytes),
    ).rejects.toThrow()

    expect(await storeArtFile(deps, second.jobId, second.leaseToken, path, bytes)).toEqual({ status: 'in-progress' })

    await database.sql`
      UPDATE replays.art_jobs SET lease_expires_at = clock_timestamp() - interval '1 second' WHERE id = ${first.jobId}
    `

    expect(await storeArtFile(deps, second.jobId, second.leaseToken, path, bytes)).toEqual({ status: 'stored' })
    expect(await deps.artStore.get(path)).toEqual(bytes)
  })

  test('the same attempt may retry an upload that failed', async () => {
    const [first] = await twoClaimedJobs()
    const path = `art/${'e'.repeat(32)}.json`
    const bytes = new TextEncoder().encode('{}')

    await expect(
      storeArtFile({ ...deps, artStore: failingArtStore() }, first.jobId, first.leaseToken, path, bytes),
    ).rejects.toThrow()

    expect(await storeArtFile(deps, first.jobId, first.leaseToken, path, bytes)).toEqual({ status: 'stored' })
  })

  test('a duplicate upload from the same attempt finds the path already stored', async () => {
    const [first] = await twoClaimedJobs()
    const path = `art/${'f'.repeat(32)}.json`
    const bytes = new TextEncoder().encode('{}')
    const stalling = stallingArtStore()

    const stalledUpload = storeArtFile(
      { ...deps, artStore: stalling.store },
      first.jobId,
      first.leaseToken,
      path,
      bytes,
    )

    await stalling.writeStarted

    expect(await storeArtFile(deps, first.jobId, first.leaseToken, path, bytes)).toEqual({ status: 'stored' })

    stalling.letWritesFinish()

    expect(await stalledUpload).toEqual({ status: 'exists' })
  })

  test('a manifest naming a file still being uploaded is refused', async () => {
    const claimed = await claimedMatchJob()
    const art = fakeArtExport()

    for (const [path, bytes] of art.files) {
      await storeArtFile(deps, claimed.jobId, claimed.leaseToken, path, bytes)
    }

    await database.sql`
      UPDATE replays.art_files SET state = 'uploading', job_id = ${claimed.jobId}, lease_token = ${claimed.leaseToken}
      WHERE path = ${art.mapPath}
    `

    const outcome = await completeArtJob(deps, claimed.jobId, claimed.leaseToken, {
      manifest: art.manifest,
      maps: [{ patch: '11.00', mapId: 136, path: art.mapPath }],
      artFormat: 3,
    })

    expect(outcome).toBe('failed')
  })

  test('no-animations marks the art failed with that code', async () => {
    const matchId = await parsedMatch()
    const claimed = (await claimArtJob(deps, report)) as ClaimedArtJob

    const failed = await failArtJob(deps, claimed.jobId, claimed.leaseToken, {
      code: 'no-animations',
      message: 'the line has no timeline.animations',
    })

    expect(failed).toBe(true)
    expect(await artOf(matchId)).toMatchObject({ state: 'failed', failure: { code: 'no-animations' } })
    expect(await claimArtJob(deps, report)).toBeNull()
  })

  // how long until the match's art job may be claimed
  async function waitSecondsOf(matchId: string): Promise<number | null> {
    const [job] = await database.sql<Array<{ seconds: number | null }>>`
      SELECT round(extract(epoch FROM wait_until - clock_timestamp()))::int AS seconds
      FROM replays.art_jobs WHERE match_id = ${matchId}
    `

    return job?.seconds ?? null
  }

  async function endWaitOf(matchId: string): Promise<void> {
    await database.sql`UPDATE replays.art_jobs SET wait_until = clock_timestamp() WHERE match_id = ${matchId}`
  }

  test('a worker-error is retried after a minute, then after 45, and the third is for good', async () => {
    const matchId = await parsedMatch()

    for (const seconds of [60, 2700]) {
      const claimed = (await claimArtJob(deps, report)) as ClaimedArtJob

      await failArtJob(deps, claimed.jobId, claimed.leaseToken, { code: 'worker-error', message: 'killed' })

      expect((await artOf(matchId))?.state).toBe('queued')
      expect(await waitSecondsOf(matchId)).toBeWithin(seconds - 5, seconds + 1)
      expect(await claimArtJob(deps, report)).toBeNull()

      await endWaitOf(matchId)
    }

    const last = (await claimArtJob(deps, report)) as ClaimedArtJob

    await failArtJob(deps, last.jobId, last.leaseToken, { code: 'worker-error', message: 'killed' })

    expect(await artOf(matchId)).toMatchObject({ state: 'failed', failure: { code: 'worker-error' } })
  })

  test('a job whose line the bucket did not give goes back for a later try', async () => {
    const matchId = await parsedMatch()

    const silent = {
      ...deps.objectStore,
      get: () => Promise.reject(new Error('GET timelines/x: the operation timed out')),
    }

    await expect(claimArtJob({ ...deps, objectStore: silent }, report)).rejects.toThrow('timed out')

    expect((await artOf(matchId))?.state).toBe('queued')
    expect(await waitSecondsOf(matchId)).toBeWithin(55, 61)

    await endWaitOf(matchId)

    expect((await claimArtJob(deps, report))?.matchId).toBe(matchId)
  })

  test('a second queueArtJob while one is active does nothing', async () => {
    const matchId = await parsedMatch()

    await queueArtJob(deps, matchId)
    await claimArtJob(deps, report)
    await queueArtJob(deps, matchId)

    expect(await artJobs()).toHaveLength(1)
  })

  test('art from a line a re-parse has since replaced is refused, and the job runs again', async () => {
    const matchId = await parsedMatch()
    const claimed = (await claimArtJob(deps, report)) as ClaimedArtJob

    await database.sql`UPDATE replays.matches SET timeline_key = 'timelines/newer.json.gz' WHERE id = ${matchId}`

    expect(await exportArt(claimed)).toBe('lease-lost')
    expect(deps.artStore.keys().filter((key) => key.startsWith('matches/'))).toEqual([])
    expect(await artJobs()).toMatchObject([{ status: 'pending' }])
    expect((await artOf(matchId))?.state).toBe('queued')
  })

  // what a re-parse does to a match's line while its art job runs
  async function replaceLine(matchId: string): Promise<string> {
    const newerKey = `timelines/${matchId}/newer.json.gz`

    await deps.objectStore.put(newerKey, Bun.gzipSync(new TextEncoder().encode(makeLine())), 'application/gzip')
    await database.sql`UPDATE replays.matches SET timeline_key = ${newerKey} WHERE id = ${matchId}`

    return newerKey
  }

  test('a failure for a line a re-parse has since replaced puts the job back', async () => {
    const matchId = await parsedMatch()
    const claimed = (await claimArtJob(deps, report)) as ClaimedArtJob

    await replaceLine(matchId)

    const failure = { code: 'no-animations' as const, message: 'the line has no timeline.animations' }

    expect(await failArtJob(deps, claimed.jobId, claimed.leaseToken, failure)).toBe(true)
    expect(await artOf(matchId)).toMatchObject({ state: 'queued', failure: null })
    expect(await artJobs()).toMatchObject([{ status: 'pending' }])
  })

  test('a refused result for a line a re-parse has since replaced puts the job back', async () => {
    const matchId = await parsedMatch()
    const claimed = (await claimArtJob(deps, report)) as ClaimedArtJob

    await replaceLine(matchId)

    const outcome = await completeArtJob(deps, claimed.jobId, claimed.leaseToken, {
      manifest: fakeArtExport().manifest,
      maps: [],
      artFormat: 3,
    })

    expect(outcome).toBe('lease-lost')
    expect((await artOf(matchId))?.state).toBe('queued')
    expect(await artJobs()).toMatchObject([{ status: 'pending' }])
  })

  test('a job out of attempts whose line was replaced runs again on the new line', async () => {
    const matchId = await parsedMatch()
    const claimed = (await claimArtJob(deps, report)) as ClaimedArtJob
    const newerKey = await replaceLine(matchId)

    await database.sql`
      UPDATE replays.art_jobs SET attempts = 3, lease_expires_at = clock_timestamp() - interval '1 second'
      WHERE id = ${claimed.jobId}
    `

    const again = await claimArtJob(deps, report)

    expect(again?.jobId).toBe(claimed.jobId)
    expect(again?.line).toEqual(await deps.objectStore.get(newerKey))
    expect((await artOf(matchId))?.state).toBe('queued')
  })

  test('a claim whose line a re-parse deletes before it is read hands out the new line', async () => {
    const matchId = await parsedMatch()
    const objectStore = deps.objectStore

    const [{ oldKey }] = await database.sql<Array<{ oldKey: string }>>`
      SELECT timeline_key AS "oldKey" FROM replays.matches WHERE id = ${matchId}
    `

    let newerKey = ''

    deps = {
      ...deps,
      objectStore: {
        ...objectStore,
        get: async (key) => {
          if (key !== oldKey || newerKey) {
            return objectStore.get(key)
          }

          newerKey = await replaceLine(matchId)
          await objectStore.delete(oldKey)

          return null
        },
      },
    }

    const claimed = await claimArtJob(deps, report)

    expect(claimed?.matchId).toBe(matchId)
    expect(claimed?.line).toEqual(await objectStore.get(newerKey))
    expect((await artOf(matchId))?.state).toBe('queued')
  })

  test('waiting low priority art moves up for a visitor, another client or an uploader', async () => {
    const replay = fakeReplay()
    const low = await apiMatch()
    const visited = await apiMatch()
    const read = await apiMatch()
    const uploaded = await apiMatch(replay)

    for (const matchId of [low, visited, read, uploaded]) {
      await readPublicParseArt(artReadDeps(), await digestOf(matchId), 100)
    }

    await getMatch({ ...deps, artHosts: null, mapPictures: noPictures }, visited)
    await readParseArt(artReadDeps(), await digestOf(read))
    await readPublicParseArt(artReadDeps(), await digestOf(low), 100)

    const accountId = randomUUID()

    await database.sql`INSERT INTO accounts.users (id) VALUES (${accountId})`

    await uploadReplays(deps, { accountId, isOperator: true, files: [new File([new Uint8Array(replay.bytes)], 'a')] })

    const waiting = await database.sql<Array<{ matchId: string }>>`
      SELECT match_id AS "matchId" FROM replays.art_jobs WHERE is_low_priority
    `

    expect(waiting.map((job) => job.matchId)).toEqual([low])
  })

  test('waiting low priority work does not age the queues', async () => {
    const matchId = await apiMatch()

    await readPublicParseArt(artReadDeps(), await digestOf(matchId), 100)
    await database.sql`UPDATE replays.art_jobs SET created_at = clock_timestamp() - interval '2 hours'`

    await database.sql`
      INSERT INTO replays.jobs (digest, kind, is_low_priority, created_at)
      SELECT digest, 'extract', true, clock_timestamp() - interval '2 hours' FROM replays.matches
    `

    expect(await inspectReplayQueue(database.sql)).toMatchObject({ oldestPendingAgeMs: 0, oldestArtPendingAgeMs: 0 })
  })

  test('art a public key asked for is claimed after the rest', async () => {
    const low = await apiMatch()
    const normal = await apiMatch()

    // the newest match goes first otherwise
    await database.sql`UPDATE replays.matches SET created_at = clock_timestamp() + interval '1 hour' WHERE id = ${low}`
    await readPublicParseArt(artReadDeps(), await digestOf(low), 100)
    await readParseArt(artReadDeps(), await digestOf(normal))

    expect((await claimArtJob(deps, report))?.matchId).toBe(normal)
    expect((await claimArtJob(deps, report))?.matchId).toBe(low)
  })

  // holds a match's row while started runs into it, then does last and lets go
  async function whileMatchHeld<T>(
    matchId: string,
    started: () => Promise<T>,
    last: (transaction: TransactionSql) => Promise<unknown> = async () => undefined,
  ): Promise<T> {
    const { running } = await database.sql.begin(async (transaction) => {
      await transaction`SELECT 1 FROM replays.matches WHERE id = ${matchId} FOR UPDATE`

      const running = started()

      await Bun.sleep(150)
      await last(transaction)

      // wrapped, so the transaction doesn't wait for it, which would never end
      return { running }
    })

    return running
  }

  test('public keys asking at the same moment queue no more art than the daily total', async () => {
    const [first, second] = [await apiMatch(), await apiMatch()]
    const [firstDigest, secondDigest] = [await digestOf(first), await digestOf(second)]

    // the first has counted but can't queue yet when the second comes
    const answers = await whileMatchHeld(first, async () => {
      const firstAnswer = readPublicParseArt(artReadDeps(), firstDigest, 1)

      await Bun.sleep(50)

      return Promise.all([firstAnswer, readPublicParseArt(artReadDeps(), secondDigest, 1)])
    })

    expect(answers).toEqual([expect.objectContaining({ state: 'queued' }), 'total-used-up'])
    expect(await artJobs()).toHaveLength(1)
    expect(await readPublicParseArt(artReadDeps(), firstDigest, 1)).toMatchObject({ state: 'queued' })
  })

  test('a visitor opening a match while a re-parse queues its art waits instead of deadlocking', async () => {
    const matchId = await apiMatch()
    const digest = await digestOf(matchId)

    const art = await whileMatchHeld(
      matchId,
      () => readParseArt(artReadDeps(), digest),
      (transaction) => queueMatchArt(transaction, matchId),
    )

    expect(art).toMatchObject({ state: 'queued' })
    expect(await artJobs()).toHaveLength(1)
  })

  test('public art counts for its day, also once a visitor moved it up', async () => {
    const [first, second] = [await apiMatch(), await apiMatch()]

    await readPublicParseArt(artReadDeps(), await digestOf(first), 1)
    await getMatch({ ...deps, artHosts: null, mapPictures: noPictures }, first)

    expect(await readPublicParseArt(artReadDeps(), await digestOf(second), 1)).toBe('total-used-up')

    await database.sql`UPDATE replays.art_jobs SET created_at = created_at - interval '1 day'`

    expect(await readPublicParseArt(artReadDeps(), await digestOf(second), 1)).toMatchObject({ state: 'queued' })
  })

  test('art a public key asks for while a visitor opens the match does not stay last', async () => {
    const matchId = await apiMatch()
    const row = (await findMatchRow(database.sql, matchId)) as StoredMatchRow

    // the visitor read the match before the public key queued its art
    await readPublicParseArt(artReadDeps(), await digestOf(matchId), 100)

    expect((await artFor(artReadDeps(), row)).state).toBe('queued')

    const [job] = await database.sql<Array<{ isLowPriority: boolean }>>`
      SELECT is_low_priority AS "isLowPriority" FROM replays.art_jobs WHERE match_id = ${matchId}
    `

    expect(job?.isLowPriority).toBe(false)
  })

  test('a match that shows no art yet is claimed before a newer one that is drawn again', async () => {
    const drawn = await parsedMatch()

    expect(await exportArt((await claimArtJob(deps, report)) as ClaimedArtJob)).toBe('completed')

    const first = await parsedMatch()

    await database.sql`UPDATE replays.matches SET created_at = clock_timestamp() + interval '1 hour' WHERE id = ${drawn}`
    await queueArtJob(deps, drawn)

    expect((await claimArtJob(deps, report))?.matchId).toBe(first)
    expect((await claimArtJob(deps, report))?.matchId).toBe(drawn)
  })

  test('warm jobs are claimed first, then the newest match', async () => {
    const older = await parsedMatch()
    const newer = await parsedMatch()

    await queueWarmJob(deps, '11.00')

    const order = []

    for (let claim = 0; claim < 3; claim++) {
      const claimed = await claimArtJob(deps, report)

      order.push(claimed?.kind === 'warm' ? 'warm' : claimed?.matchId)
    }

    expect(order).toEqual(['warm', newer, older])
  })

  test('the match stored last goes first, however long ago it was played and whoever sent it', async () => {
    const upload = await parsedMatch()
    const partnerFile = await askedApiMatch()
    const oldReplay = await parsedMatch()

    await database.sql`UPDATE replays.matches SET played_at = now() WHERE id = ${upload}`
    await database.sql`UPDATE replays.matches SET played_at = now() - interval '1 year' WHERE id = ${oldReplay}`

    const order = []

    for (let claim = 0; claim < 3; claim++) {
      order.push((await claimArtJob(deps, report))?.matchId)
    }

    expect(order).toEqual([oldReplay, partnerFile, upload])
  })

  // the longest waiting job gets a turn once ten minutes have passed since the last one
  async function letTheTurnComeUp(): Promise<void> {
    await database.sql`
      UPDATE replays.maintenance SET last_run_at = clock_timestamp() - interval '11 minutes'
      WHERE name = 'longest-waiting-art'
    `
  }

  test('a match that newer ones keep passing by gets its turn, one job every ten minutes', async () => {
    const waiting = await askedApiMatch()
    const second = await parsedMatch()

    await database.sql`UPDATE replays.matches SET played_at = now() WHERE id = ${second}`

    const newer = await parsedMatch()

    await letTheTurnComeUp()

    expect((await claimArtJob(deps, report))?.matchId).toBe(waiting)
    expect((await claimArtJob(deps, report))?.matchId).toBe(newer)
    expect((await claimArtJob(deps, report))?.matchId).toBe(second)
  })

  test('the turn also goes to a match only a public key asked for', async () => {
    const waiting = await apiMatch()

    await queueMatchArt(database.sql, waiting, { isPublic: true })

    const newer = await parsedMatch()

    await letTheTurnComeUp()

    expect((await claimArtJob(deps, report))?.matchId).toBe(waiting)
    expect((await claimArtJob(deps, report))?.matchId).toBe(newer)
  })

  test('a warm job does not use up the turn of the match that waited longest', async () => {
    const waiting = await askedApiMatch()
    const newer = await parsedMatch()

    await queueWarmJob(deps, '11.00')

    await letTheTurnComeUp()

    expect((await claimArtJob(deps, report))?.kind).toBe('warm')
    expect((await claimArtJob(deps, report))?.matchId).toBe(waiting)
    expect((await claimArtJob(deps, report))?.matchId).toBe(newer)
  })

  test('a warm job that waits for its next try does not hold up that turn', async () => {
    const waiting = await askedApiMatch()

    await parsedMatch()
    await queueWarmJob(deps, '11.00')

    const warm = (await claimArtJob(deps, report)) as ClaimedArtJob

    await failArtJob(deps, warm.jobId, warm.leaseToken, { code: 'worker-error', message: 'killed' })

    await letTheTurnComeUp()

    expect((await claimArtJob(deps, report))?.matchId).toBe(waiting)
  })

  test('a warm job stores its maps without a manifest', async () => {
    await queueWarmJob(deps, '11.00')

    const claimed = (await claimArtJob(deps, report)) as ClaimedArtJob
    const art = fakeArtExport()

    expect(claimed).toMatchObject({ kind: 'warm', matchId: null, line: null })

    // the map file after the sheets it names
    const warmed = [...art.files].filter(([path]) => path.startsWith('sheets/') || path === art.mapPath)

    for (const [path, bytes] of warmed) {
      await storeArtFile(deps, claimed.jobId, claimed.leaseToken, path, bytes)
    }

    const outcome = await completeArtJob(deps, claimed.jobId, claimed.leaseToken, {
      manifest: null,
      maps: [{ patch: '11.00', mapId: 136, path: art.mapPath }],
      artFormat: 3,
    })

    expect(outcome).toBe('completed')
    expect(await mapFiles()).toEqual([{ patch: '11.00', mapId: 136, path: art.mapPath }])
  })

  test('a report queues one warm job for each patch never warmed, even one reported before art', async () => {
    await database.sql`INSERT INTO replays.worker_reports (patch) VALUES ('10.09')`

    await noteWorkerReport(deps, { ...report, patches: ['11.00', '10.09', '11.01'] })
    await noteWorkerReport(deps, { ...report, patches: ['11.00', '10.09', '11.01'] })

    expect(await artJobs()).toEqual([
      { kind: 'warm', matchId: null, patch: '10.09', status: 'pending' },
      { kind: 'warm', matchId: null, patch: '11.01', status: 'pending' },
    ])
  })

  test('a patch the worker only has in its library is not warmed', async () => {
    await noteWorkerReport(deps, { ...report, patches: ['11.01'], libraryPatches: ['11.00', '10.09', '8.15'] })

    expect(await artJobs()).toEqual([{ kind: 'warm', matchId: null, patch: '11.01', status: 'pending' }])
  })

  test('a patch whose warm job failed is not warmed again on its own', async () => {
    await database.sql`
      INSERT INTO replays.art_jobs (kind, patch, status, failure)
      VALUES ('warm', '11.01', 'failed', '{"code":"export-failed","message":"x"}')
    `

    await noteWorkerReport(deps, { ...report, patches: ['11.01'] })

    expect((await artJobs()).filter((job) => job.status === 'pending')).toEqual([])
  })

  test('a report with a new art format queues art only for matches drawn in another format', async () => {
    const current = await parsedMatch()
    const outdated = await parsedMatch()
    const never = await parsedMatch()

    await database.sql`UPDATE replays.art_jobs SET status = 'completed'`
    await database.sql`UPDATE replays.matches SET art_state = 'ready', art_format = 3, art_manifest_key = 'k' WHERE id = ${current}`
    await database.sql`UPDATE replays.matches SET art_state = 'ready', art_format = 2, art_manifest_key = 'k' WHERE id = ${outdated}`
    await database.sql`UPDATE replays.matches SET art_state = 'none' WHERE id = ${never}`

    await noteWorkerReport(deps, { ...report, artFormat: 3 })
    await noteWorkerReport(deps, { ...report, artFormat: 3 })

    const pending = (await artJobs()).filter((job) => job.status === 'pending').map((job) => job.matchId)

    expect(pending).toHaveLength(2)
    expect(pending).toEqual(expect.arrayContaining([outdated, never]))
    expect((await artOf(outdated))?.state).toBe('queued')
  })

  test('a report with a new art format leaves a match nobody uploaded or opened for its first visit', async () => {
    const opened = await parsedMatch()
    const unopened = await apiMatch()

    await database.sql`UPDATE replays.art_jobs SET status = 'completed'`

    await noteWorkerReport(deps, { ...report, artFormat: 3 })

    const pending = (await artJobs()).filter((job) => job.status === 'pending').map((job) => job.matchId)

    expect(pending).toEqual([opened])
    expect((await artOf(unopened))?.state).toBe('none')
  })

  test('a report with a new art format queues no art for a match without a timeline', async () => {
    const withTimeline = await parsedMatch()
    const withoutTimeline = await parsedMatch(report, makeLine({ queue: 'custom' }))

    await database.sql`UPDATE replays.art_jobs SET status = 'completed'`

    await noteWorkerReport(deps, { ...report, artFormat: 3 })

    const pending = (await artJobs()).filter((job) => job.status === 'pending').map((job) => job.matchId)

    expect(pending).toEqual([withTimeline])
    expect((await artOf(withoutTimeline))?.state).toBe('none')
  })

  test('a new art format is only recorded once its matches are queued', async () => {
    const matchId = await parsedMatch()

    await database.sql`UPDATE replays.art_jobs SET status = 'completed'`

    await database.sql.unsafe(`
      CREATE FUNCTION replays.refuse_art_job() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN RAISE EXCEPTION 'art job refused'; END $$
    `)

    await database.sql.unsafe(`
      CREATE TRIGGER refuse_art_job BEFORE INSERT ON replays.art_jobs
      FOR EACH ROW EXECUTE FUNCTION replays.refuse_art_job()
    `)

    try {
      await expect(noteWorkerReport(deps, { ...report, artFormat: 3 })).rejects.toThrow('art job refused')
    } finally {
      await database.sql.unsafe('DROP TRIGGER refuse_art_job ON replays.art_jobs')
      await database.sql.unsafe('DROP FUNCTION replays.refuse_art_job()')
    }

    await noteWorkerReport(deps, { ...report, artFormat: 3 })

    const pending = (await artJobs()).filter((job) => job.status === 'pending')

    expect(pending).toEqual([{ kind: 'match', matchId, patch: '11.00', status: 'pending' }])
  })
})

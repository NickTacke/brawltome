import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'bun:test'
import { randomUUID } from 'node:crypto'
import type { Accounts } from '@brawltome/accounts'
import type { TestDatabase } from '@brawltome/foundation/testing'
import { createTestDatabase, silentLogger } from '@brawltome/foundation/testing'
import { queueMatchArt } from '../art-queue'
import { peekParseArt, readParseArt, readPublicParseArt } from '../art-read'
import { artPackKey, replayKey } from '../domain/keys'
import { queueExtract, readExtract } from '../extracts'
import { readMatchInsightsFor } from '../insights'
import type { WorkerReport } from '../jobs'
import { claimJob, completeJob } from '../jobs'
import { expireMatches, expireMatchesIfDue, keepMatch, noteOpened, openMatch, reviveMatch } from '../match-expiry'
import { fillMatchLists } from '../match-list-upkeep'
import type { ReplaysDeps } from '../model'
import { PLAYBACK_VERSION, readPlaybackFor } from '../playback'
import { getMatch } from '../reads'
import { readReplayData } from '../replay-data'
import { storeReplayFile } from '../replay-files'
import { readReplayTimeline } from '../replay-timeline'
import { uploadReplays } from '../upload'
import { noteWorkerReport } from '../worker-report'
import { fakeLayout } from './fixtures/art'
import { insightLine } from './fixtures/insight-lines'
import { fakeReplay } from './fixtures/replays'
import { createMemoryObjectStore, replaysTestModules, untilLockWait } from './testing'

const connectionString = process.env.DATABASE_URL
const report: WorkerReport = { build: 'dev-1', patches: ['11.00'], artFormat: null }
const artHosts = { files: 'https://art.brawltome.app', packs: 'https://api.brawltome.app/match-art' }

type MemoryStore = ReturnType<typeof createMemoryObjectStore>

describe.skipIf(!connectionString)('matches nobody opens', () => {
  let database: TestDatabase
  let deps: ReplaysDeps & { objectStore: MemoryStore; artStore: MemoryStore }

  beforeAll(async () => {
    database = await createTestDatabase({ label: 'replays_expiry', modules: replaysTestModules })
  }, 20_000)

  afterAll(async () => {
    await database?.drop()
  }, 20_000)

  beforeEach(async () => {
    await database.sql`
      TRUNCATE replays.art_jobs, replays.jobs, replays.match_uploads, replays.match_players, replays.matches,
        replays.uploads, replays.extracts, replays.replay_files, replays.worker_reports, replays.builds
    `

    await database.sql`INSERT INTO replays.builds (build) VALUES ('dev-1')`
    // every upkeep just ran, so a claim starts none unless a test says so
    await database.sql`UPDATE replays.maintenance SET last_run_at = clock_timestamp()`

    deps = {
      database,
      objectStore: createMemoryObjectStore(),
      artStore: createMemoryObjectStore(),
      accounts: {} as Accounts,
      logger: silentLogger,
    }
  })

  type StoredMatch = { id: string; digest: string }

  // a ranked game a partner sent, which nobody uploaded
  async function apiMatch(): Promise<StoredMatch> {
    const replay = fakeReplay()

    await storeReplayFile(deps, replay)
    await database.sql.begin((transaction) => queueExtract(deps.objectStore, transaction, replay))
    await playNext()

    return matchOf(replay.digest)
  }

  async function uploadedMatch(): Promise<StoredMatch> {
    const replay = fakeReplay()

    await upload(replay)
    await playNext()

    return matchOf(replay.digest)
  }

  async function upload(replay: ReturnType<typeof fakeReplay>): Promise<void> {
    const accountId = randomUUID()

    await database.sql`INSERT INTO accounts.users (id) VALUES (${accountId})`

    await uploadReplays(deps, {
      accountId,
      isOperator: true,
      files: [new File([new Uint8Array(replay.bytes)], 'a.replay')],
    })
  }

  async function playNext(worker = report): Promise<void> {
    const claimed = await claimJob(deps, worker)

    const outcome = await completeJob(deps, {
      jobId: claimed?.jobId as string,
      leaseToken: claimed?.leaseToken as string,
      line: insightLine(),
    })

    expect(outcome).toBe('completed')
  }

  async function matchOf(digest: string): Promise<StoredMatch> {
    const [match] = await database.sql<Array<{ id: string }>>`SELECT id FROM replays.matches WHERE digest = ${digest}`

    return { id: match?.id, digest }
  }

  async function letDaysPass(days: number): Promise<void> {
    await database.sql`UPDATE replays.matches SET kept_until = kept_until - ${days} * interval '1 day'`
  }

  async function daysKept({ id }: StoredMatch): Promise<number> {
    const [match] = await database.sql<Array<{ days: number }>>`
      SELECT round(extract(epoch FROM kept_until - clock_timestamp()) / 86400)::int AS days
      FROM replays.matches WHERE id = ${id}
    `

    return match?.days
  }

  async function giveArt({ id }: StoredMatch): Promise<string> {
    const key = artPackKey(id, 'dev-1', randomUUID())

    await deps.artStore.put(key, new Uint8Array([1]), 'application/octet-stream')

    await database.sql`
      UPDATE replays.matches SET art_state = 'ready', art_manifest_key = ${key}, art_format = 4 WHERE id = ${id}
    `

    return key
  }

  function insightKeys({ id }: StoredMatch): string[] {
    return deps.objectStore.keys().filter((key) => key.startsWith(`insights/${id}/`))
  }

  // what an art export stores for the match's map, under a new address each time the layout changes
  async function setMapFile(digit: string): Promise<void> {
    const path = `maps/${digit.repeat(32)}.json`

    await database.sql`
      INSERT INTO replays.map_files (patch, map_id, path) SELECT DISTINCT patch, map_id, ${path} FROM replays.matches
      ON CONFLICT (patch, map_id) DO UPDATE SET path = excluded.path
    `

    await deps.artStore.put(path, new TextEncoder().encode(JSON.stringify({ layout: fakeLayout })), 'application/json')
  }

  function openPage({ id }: StoredMatch) {
    return getMatch({ ...deps, artHosts, mapPictures: async () => new Map() }, id)
  }

  function revive({ digest }: StoredMatch): Promise<boolean> {
    return database.sql.begin((transaction) => reviveMatch(transaction, digest))
  }

  async function expiredMatch(): Promise<StoredMatch> {
    const match = await apiMatch()

    await letDaysPass(31)
    expect(await expireMatches(deps)).toBe(1)

    return match
  }

  test('after 30 days its line, timeline and art go, and its file, stats and insights stay', async () => {
    const match = await apiMatch()

    await readReplayTimeline(deps, match.digest)
    await readPlaybackFor(deps, match.id, { build: 'dev-1', version: PLAYBACK_VERSION })

    const artKey = await giveArt(match)

    await database.sql`UPDATE replays.matches SET kept_until = clock_timestamp()`

    const before = deps.objectStore.keys()

    expect(before.some((key) => key.startsWith('lines/'))).toBe(true)
    expect(before.some((key) => key.startsWith('replay-timeline/'))).toBe(true)
    expect(before.some((key) => key.startsWith('playback/'))).toBe(true)
    expect(await expireMatches(deps)).toBe(1)

    const after = deps.objectStore.keys()

    expect(after).toContain(replayKey(match.digest))
    expect(after.filter((key) => !key.startsWith('replays/')).every((key) => key.startsWith('insights/'))).toBe(true)
    expect(deps.artStore.keys()).not.toContain(artKey)

    const [players] = await database.sql`
      SELECT count(*)::int AS count FROM replays.match_players WHERE match_id = ${match.id}
    `

    expect(players?.count).toBe(2)
    expect(await expireMatches(deps)).toBe(0)
  })

  test('reading its data keeps it 30 days from then, and playing it back 90', async () => {
    const match = await apiMatch()

    expect(await daysKept(match)).toBe(30)

    await letDaysPass(20)
    await readReplayData(deps, match.digest)
    expect(await daysKept(match)).toBe(30)

    await readReplayTimeline(deps, match.digest)
    expect(await daysKept(match)).toBe(90)

    await readReplayData(deps, match.digest)
    expect(await daysKept(match)).toBe(90)

    await letDaysPass(60)
    await openPage(match)
    expect(await daysKept(match)).toBe(90)

    await letDaysPass(60)
    await readParseArt({ ...deps, artHosts }, match.digest)
    expect(await daysKept(match)).toBe(90)

    await letDaysPass(60)
    await readPublicParseArt({ ...deps, artHosts }, match.digest, 0)
    expect(await daysKept(match)).toBe(90)
  })

  test('a read never waits for a parse that holds the match', async () => {
    const match = await apiMatch()

    await letDaysPass(20)

    await database.sql.begin(async (transaction) => {
      await transaction`SELECT 1 FROM replays.matches WHERE id = ${match.id} FOR UPDATE`
      await noteOpened(database.sql, match.digest, 'watched')
    })

    expect(await daysKept(match)).toBe(10)
  })

  test('an uploaded match keeps everything', async () => {
    const match = await uploadedMatch()

    await letDaysPass(400)

    expect(await expireMatches(deps)).toBe(0)
    expect((await readExtract(database.sql, match.digest)).status).toBe('done')
  })

  test('one BrawlTome uses on its own pages keeps everything, also after it is opened or parsed again', async () => {
    const match = await apiMatch()

    await keepMatch(deps.database, match.digest)
    await noteOpened(database.sql, match.digest, 'watched')
    await noteWorkerReport(deps, { ...report, build: 'dev-2' })
    await playNext({ ...report, build: 'dev-2' })
    await letDaysPass(400)

    expect(await expireMatches(deps)).toBe(0)
    expect((await readExtract(database.sql, match.digest)).status).toBe('done')
  })

  test('one a player is sending right now waits', async () => {
    const match = await apiMatch()
    const accountId = randomUUID()

    await database.sql`INSERT INTO accounts.users (id) VALUES (${accountId})`

    await database.sql`
      INSERT INTO replays.uploads (account_id, digest, byte_size) VALUES (${accountId}, ${match.digest}, 64)
    `

    await letDaysPass(31)

    expect(await expireMatches(deps)).toBe(0)
  })

  // the peek itself notes no visit, so something else has to wait for the cleanup
  async function openThenPeek({ id, digest }: StoredMatch) {
    await openMatch(database.sql, id)

    return peekParseArt({ ...deps, artHosts }, digest)
  }

  const readers: Array<[string, (match: StoredMatch) => Promise<unknown>, unknown]> = [
    ['page', openPage, expect.objectContaining({ timelinePath: null, playbackPath: null })],
    ['timeline', ({ digest }) => readReplayTimeline(deps, digest), { status: 'not-done' }],
    ['data', ({ digest }) => readReplayData(deps, digest), null],
    ['art', ({ digest }) => readParseArt({ ...deps, artHosts }, digest), 'not-done'],
    ['art by a public key', ({ digest }) => readPublicParseArt({ ...deps, artHosts }, digest, 9), 'not-done'],
    ['art as it stands', openThenPeek, null],
  ]

  test.each(readers)('a read of its %s that meets the cleanup finds no line', async (_name, read, expected) => {
    const match = await apiMatch()

    await giveArt(match)
    await letDaysPass(31)

    let reading: Promise<unknown> | undefined

    // what the cleanup does, held open until the read waits for it
    await database.sql.begin(async (transaction) => {
      await transaction`
        UPDATE replays.matches SET timeline_key = NULL, art_state = 'none', art_manifest_key = NULL
        WHERE id = ${match.id}
      `

      reading = read(match)

      await untilLockWait(database)
    })

    expect(await reading).toEqual(expected)
  })

  test('one opened after the cleanup listed it stays', async () => {
    const match = await apiMatch()

    await letDaysPass(31)

    let cleanup: Promise<number> | undefined

    // the cleanup lists the match, then waits for its file's row while somebody opens it
    await database.sql.begin(async (transaction) => {
      await transaction`SELECT 1 FROM replays.replay_files WHERE digest = ${match.digest} FOR UPDATE`

      cleanup = expireMatches(deps)

      await untilLockWait(database)
      await noteOpened(database.sql, match.digest, 'watched')
    })

    expect(await cleanup).toBe(0)
    expect((await readExtract(database.sql, match.digest)).status).toBe('done')
  })

  test('a store that fails leaves the rest of the run going, and logs what stayed behind', async () => {
    const logged: string[] = []

    await apiMatch()
    await apiMatch()
    await letDaysPass(31)

    const failing = {
      ...deps,
      objectStore: { ...deps.objectStore, delete: () => Promise.reject(new Error('store is down')) },
      logger: { ...silentLogger, error: (event: string) => void logged.push(event) },
    }

    expect(await expireMatches(failing)).toBe(2)
    expect(logged).toEqual(['replays.match_expiry.files_left', 'replays.match_expiry.files_left'])
  })

  test('one being drawn or parsed waits', async () => {
    const drawn = await apiMatch()
    const parsed = await apiMatch()

    await queueMatchArt(database.sql, drawn.id)
    await database.sql`INSERT INTO replays.jobs (digest, kind) VALUES (${parsed.digest}, 'reparse')`
    await letDaysPass(31)

    expect(await expireMatches(deps)).toBe(0)
  })

  test('the first visitor has its file played again, and its art waits on that', async () => {
    const match = await expiredMatch()
    const opened = await openPage(match)
    const waiting = { timelinePath: null, playbackPath: null, art: { state: 'queued', manifestUrl: null } }

    expect(opened).toMatchObject(waiting)
    expect(opened?.insights).not.toBeNull()
    expect(await openPage(match)).toMatchObject(waiting)
    // nothing to draw yet
    expect(await artJobs()).toBe(0)

    await playNext()

    const read = await openPage(match)

    expect(read?.art.state).toBe('queued')
    expect(read?.timelinePath).not.toBeNull()
    expect(await artJobs()).toBe(1)
    expect(await claimJob(deps, report)).toBeNull()
  })

  test('with its file gone only the result and the stats are left', async () => {
    const match = await expiredMatch()

    await database.sql`UPDATE replays.replay_files SET deleted_at = clock_timestamp()`

    expect(await openPage(match)).toMatchObject({ timelinePath: null, art: { state: 'none' } })
    expect(await queueMatchArt(database.sql, match.id)).toBe(false)
    expect(await artJobs()).toBe(0)
    expect((await readExtract(database.sql, match.digest)).status).toBe('gone')
    expect(await claimJob(deps, report)).toBeNull()
  })

  test('a file that no longer plays is not tried on every visit', async () => {
    const match = await expiredMatch()

    expect(await revive(match)).toBe(true)

    const claimed = await claimJob(deps, report)

    await database.sql`
      UPDATE replays.jobs SET status = 'failed', lease_token = NULL, lease_expires_at = NULL,
        failure = '{"code":"game-error","message":"x"}'::jsonb
      WHERE id = ${claimed?.jobId as string}
    `

    expect(await openPage(match)).toMatchObject({ timelinePath: null, art: { state: 'none' } })
    expect(await claimJob(deps, report)).toBeNull()
  })

  test('one read again for a partner is kept another 30 days', async () => {
    const match = await expiredMatch()

    await revive(match)
    await playNext()

    const kept = await database.sql`SELECT insights_key FROM replays.matches`

    expect(kept.map((row) => row.insights_key)).toEqual([null])
    expect(await daysKept(match)).toBe(30)
    expect(await expireMatches(deps)).toBe(0)
  })

  test('a new build reading it again keeps it no longer, and a parse somebody asked for keeps it 30 days', async () => {
    const match = await apiMatch()
    const newBuild = { ...report, build: 'dev-2' }

    await letDaysPass(27)
    await noteWorkerReport(deps, newBuild)
    await playNext(newBuild)

    const [reread] = await database.sql`SELECT build FROM replays.matches WHERE id = ${match.id}`

    expect(reread?.build).toBe('dev-2')
    expect(await daysKept(match)).toBe(3)

    await database.sql`INSERT INTO replays.jobs (digest, kind) VALUES (${match.digest}, 'extract')`
    await playNext(newBuild)
    expect(await daysKept(match)).toBe(30)
  })

  test('a re-read a partner waits on keeps it 30 days', async () => {
    const match = await expiredMatch()

    // queued by a new build that listed the match just before the cleanup took its line
    await database.sql`INSERT INTO replays.jobs (digest, kind) VALUES (${match.digest}, 'reparse')`
    expect(await revive(match)).toBe(true)

    const jobs = await database.sql`SELECT kind FROM replays.jobs WHERE status = 'pending'`

    // the partner's parse waits on the re-read
    expect(jobs.map((job) => job.kind)).toEqual(['reparse'])

    await playNext()

    expect(await daysKept(match)).toBe(30)
    expect(await expireMatches(deps)).toBe(0)
  })

  test('its insights stay when its map gets another layout afterwards', async () => {
    const match = await apiMatch()

    await setMapFile('1')
    await readMatchInsightsFor(deps, match.id)
    // the ones from before the map had a layout
    await deps.objectStore.delete(insightKeys(match).find((key) => key.endsWith('-none.json.gz')) as string)
    await letDaysPass(31)
    expect(await expireMatches(deps)).toBe(1)

    await setMapFile('2')
    await database.sql`UPDATE replays.replay_files SET deleted_at = clock_timestamp()`

    expect((await openPage(match))?.insights).not.toBeNull()

    await database.sql`TRUNCATE replays.map_files`
  })

  test('one nobody opened since its map got another layout has its insights worked out before its line goes', async () => {
    const match = await apiMatch()

    await setMapFile('1')
    await letDaysPass(31)
    expect(await expireMatches(deps)).toBe(1)

    expect(insightKeys(match)).toHaveLength(2)
    expect((await openPage(match))?.insights).not.toBeNull()

    await database.sql`TRUNCATE replays.map_files`
  })

  test('one whose insights cannot be read keeps its line another day, and the others go', async () => {
    const broken = await apiMatch()
    const fine = await apiMatch()

    await letDaysPass(31)

    const failing = {
      ...deps,
      objectStore: {
        ...deps.objectStore,
        get: async (key: string) => {
          if (key.startsWith(`insights/${broken.id}/`)) {
            throw new Error('store is down')
          }

          return deps.objectStore.get(key)
        },
      },
    }

    expect(await expireMatches(failing)).toBe(1)
    expect((await readExtract(database.sql, broken.digest)).status).toBe('done')
    expect((await readExtract(database.sql, fine.digest)).status).toBe('gone')
    expect(await daysKept(broken)).toBe(1)
  })

  test('one whose line is lost is let go, and the next visitor has its file played again', async () => {
    const match = await apiMatch()

    for (const key of [...insightKeys(match), ...deps.objectStore.keys().filter((key) => key.startsWith('lines/'))]) {
      await deps.objectStore.delete(key)
    }

    await letDaysPass(31)
    expect(await expireMatches(deps)).toBe(1)
    expect((await openPage(match))?.art.state).toBe('queued')
  })

  test('a parse by a new build takes the copies of the build before with it', async () => {
    const match = await apiMatch()

    await readReplayTimeline(deps, match.digest)
    await readPlaybackFor(deps, match.id, { build: 'dev-1', version: PLAYBACK_VERSION })
    await noteWorkerReport(deps, { ...report, build: 'dev-2' })
    await playNext({ ...report, build: 'dev-2' })

    const copies = deps.objectStore.keys().filter((key) => !/^(replays|insights)\//.test(key))

    expect(copies).toHaveLength(1)
    expect(copies[0]).toStartWith('lines/')
    expect(copies[0]).toContain('/dev-2-')
  })

  test('sending the file again reads it again, whether a partner or a player sends it', async () => {
    const fromPartner = fakeReplay()
    const fromPlayer = fakeReplay()

    for (const replay of [fromPartner, fromPlayer]) {
      await storeReplayFile(deps, replay)
      await database.sql.begin((transaction) => queueExtract(deps.objectStore, transaction, replay))
      await playNext()
    }

    await letDaysPass(31)
    expect(await expireMatches(deps)).toBe(2)

    await database.sql.begin((transaction) => queueExtract(deps.objectStore, transaction, fromPartner))
    await playNext()
    await upload(fromPlayer)
    await playNext()

    expect((await readExtract(database.sql, fromPartner.digest)).status).toBe('done')
    expect((await readExtract(database.sql, fromPlayer.digest)).status).toBe('done')
    // the player's art is drawn up front, and the partner's still waits until somebody asks
    expect(await artJobs()).toBe(1)
  })

  test('neither a new parser build nor the list upkeep brings one back', async () => {
    const match = await expiredMatch()

    await database.sql`UPDATE replays.matches SET best_string_tried_at = NULL`
    await noteWorkerReport(deps, { ...report, build: 'dev-2' })
    await fillMatchLists(deps)

    const [tried] = await database.sql`SELECT 1 FROM replays.matches WHERE best_string_tried_at IS NOT NULL`

    expect(tried).toBeUndefined()

    expect(await claimJob(deps, { ...report, build: 'dev-2' })).toBeNull()
    expect((await readExtract(database.sql, match.digest)).status).toBe('gone')
  })

  test('runs at most once a minute', async () => {
    await apiMatch()
    await letDaysPass(31)

    await expireMatchesIfDue(deps, new Date())
    expect(await linesLeft()).toBe(1)

    await expireMatchesIfDue(deps, new Date(Date.now() + 2 * 60 * 1000))
    expect(await linesLeft()).toBe(0)
  })

  async function artJobs(): Promise<number> {
    const [row] = await database.sql<Array<{ count: number }>>`
      SELECT count(*)::int AS count FROM replays.art_jobs WHERE kind = 'match'
    `

    return row?.count
  }

  async function linesLeft(): Promise<number> {
    const [row] = await database.sql<Array<{ count: number }>>`
      SELECT count(*)::int AS count FROM replays.matches WHERE timeline_key IS NOT NULL
    `

    return row?.count
  }
})

import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'bun:test'
import { randomUUID } from 'node:crypto'
import type { Accounts } from '@brawltome/accounts'
import { accountsTestModules } from '@brawltome/accounts/testing'
import type { TestDatabase } from '@brawltome/foundation/testing'
import { createTestDatabase, silentLogger } from '@brawltome/foundation/testing'
import { queueMatchArt } from '../art-queue'
import { readParseArt } from '../art-read'
import { queueExtract, readExtract } from '../extracts'
import { replaysModule } from '../index'
import type { WorkerReport } from '../jobs'
import { claimJob, completeJob } from '../jobs'
import { artPackKey, replayKey } from '../keys'
import { noteWorkerReport } from '../maintenance'
import { expireMatches, expireMatchesIfDue, noteOpened, reviveMatch } from '../match-expiry'
import { fillMatchLists } from '../match-list-upkeep'
import type { ReplaysDeps } from '../model'
import { getMatch } from '../reads'
import { readReplayData } from '../replay-data'
import { storeReplayFile } from '../replay-files'
import { readReplayTimeline } from '../replay-timeline'
import { createMemoryObjectStore } from '../testing'
import { uploadReplays } from '../upload'
import { insightLine } from './fixtures/insight-lines'
import { fakeReplay } from './fixtures/replays'

const connectionString = process.env.DATABASE_URL
const report: WorkerReport = { build: 'dev-1', patches: ['11.00'], artFormat: null }
const artHosts = { files: 'https://art.brawltome.app', packs: 'https://api.brawltome.app/match-art' }

type MemoryStore = ReturnType<typeof createMemoryObjectStore>

describe.skipIf(!connectionString)('matches nobody opens', () => {
  let database: TestDatabase
  let deps: ReplaysDeps & { objectStore: MemoryStore; artStore: MemoryStore }

  beforeAll(async () => {
    database = await createTestDatabase({ label: 'replays_expiry', modules: [...accountsTestModules, replaysModule] })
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

  async function playNext(): Promise<void> {
    const claimed = await claimJob(deps, report)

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

  function openPage({ id }: StoredMatch) {
    return getMatch({ ...deps, artHosts, mapPictures: async () => new Map() }, id)
  }

  function revive({ digest }: StoredMatch): Promise<boolean> {
    return database.sql.begin((transaction) => reviveMatch(transaction, digest))
  }

  async function expiredMatch(): Promise<StoredMatch> {
    const match = await apiMatch()

    await letDaysPass(8)
    expect(await expireMatches(deps)).toBe(1)

    return match
  }

  test('after 7 days its line, timeline and art go, and its file, stats and insights stay', async () => {
    const match = await apiMatch()

    await readReplayTimeline(deps, match.digest)

    const artKey = await giveArt(match)

    await database.sql`UPDATE replays.matches SET kept_until = clock_timestamp()`

    const before = deps.objectStore.keys()

    expect(before.some((key) => key.startsWith('lines/'))).toBe(true)
    expect(before.some((key) => key.startsWith('replay-timeline/'))).toBe(true)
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

  test('reading its data keeps it 7 days from then, and playing it back 90', async () => {
    const match = await apiMatch()

    expect(await daysKept(match)).toBe(7)

    await letDaysPass(5)
    await readReplayData(deps, match.digest)
    expect(await daysKept(match)).toBe(7)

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
  })

  test('a read never waits for a parse that holds the match', async () => {
    const match = await apiMatch()

    await letDaysPass(5)

    await database.sql.begin(async (transaction) => {
      await transaction`SELECT 1 FROM replays.matches WHERE id = ${match.id} FOR UPDATE`
      await noteOpened(database.sql, match.digest, 'watched')
    })

    expect(await daysKept(match)).toBe(2)
  })

  test('an uploaded match keeps everything', async () => {
    const match = await uploadedMatch()

    await letDaysPass(400)

    expect(await expireMatches(deps)).toBe(0)
    expect((await readExtract(database.sql, match.digest)).status).toBe('done')
  })

  test('one being drawn or parsed waits', async () => {
    const drawn = await apiMatch()
    const parsed = await apiMatch()

    await queueMatchArt(database.sql, drawn.id)
    await database.sql`INSERT INTO replays.jobs (digest, kind) VALUES (${parsed.digest}, 'reparse')`
    await letDaysPass(8)

    expect(await expireMatches(deps)).toBe(0)
  })

  test('the first visitor has its file played again, and the page says so until it is read', async () => {
    const match = await expiredMatch()
    const opened = await openPage(match)

    expect(opened).toMatchObject({ isReading: true, timelinePath: null, playbackPath: null, art: { state: 'none' } })
    expect(opened?.insights).not.toBeNull()
    expect(await openPage(match)).toMatchObject({ isReading: true })

    await playNext()

    const read = await openPage(match)

    expect(read).toMatchObject({ isReading: false, art: { state: 'queued' } })
    expect(read?.timelinePath).not.toBeNull()
    expect(await claimJob(deps, report)).toBeNull()
  })

  test('with its file gone only the result and the stats are left', async () => {
    const match = await expiredMatch()

    await database.sql`UPDATE replays.replay_files SET deleted_at = clock_timestamp()`

    expect(await openPage(match)).toMatchObject({ isReading: false, timelinePath: null })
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

    expect(await openPage(match)).toMatchObject({ isReading: false })
    expect(await claimJob(deps, report)).toBeNull()
  })

  test('sending the file again reads it again, whether a partner or a player sends it', async () => {
    const fromPartner = fakeReplay()
    const fromPlayer = fakeReplay()

    for (const replay of [fromPartner, fromPlayer]) {
      await storeReplayFile(deps, replay)
      await database.sql.begin((transaction) => queueExtract(deps.objectStore, transaction, replay))
      await playNext()
    }

    await letDaysPass(8)
    expect(await expireMatches(deps)).toBe(2)

    await database.sql.begin((transaction) => queueExtract(deps.objectStore, transaction, fromPartner))
    await playNext()
    await upload(fromPlayer)
    await playNext()

    expect((await readExtract(database.sql, fromPartner.digest)).status).toBe('done')
    expect((await readExtract(database.sql, fromPlayer.digest)).status).toBe('done')
  })

  test('neither a new parser build nor the list upkeep brings one back', async () => {
    const match = await expiredMatch()

    await noteWorkerReport(deps, { ...report, build: 'dev-2' })
    await fillMatchLists(deps)

    expect(await claimJob(deps, { ...report, build: 'dev-2' })).toBeNull()
    expect((await readExtract(database.sql, match.digest)).status).toBe('gone')
  })

  test('runs at most once a minute', async () => {
    await apiMatch()
    await letDaysPass(8)

    await expireMatchesIfDue(deps, new Date())
    expect(await linesLeft()).toBe(1)

    await expireMatchesIfDue(deps, new Date(Date.now() + 2 * 60 * 1000))
    expect(await linesLeft()).toBe(0)
  })

  async function linesLeft(): Promise<number> {
    const [row] = await database.sql<Array<{ count: number }>>`
      SELECT count(*)::int AS count FROM replays.matches WHERE timeline_key IS NOT NULL
    `

    return row?.count
  }
})

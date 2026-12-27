import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'bun:test'
import { randomUUID } from 'node:crypto'
import type { Accounts } from '@brawltome/accounts'
import type { TestDatabase } from '@brawltome/foundation/testing'
import { createTestDatabase, silentLogger } from '@brawltome/foundation/testing'
import type { JobFailureCode } from '../jobs'
import { claimJob, completeJob, failJob, releaseJob, renewLease } from '../jobs'
import type { ReplaysDeps } from '../model'
import { uploadReplays } from '../upload'
import { makeLine } from './fixtures/lines'
import { fakeReplay } from './fixtures/replays'
import { createMemoryObjectStore, replaysTestModules, untilLockWait } from './testing'

const connectionString = process.env.DATABASE_URL

// as replays from before patch 10.09 have them
const namesOnly = [
  { slot: 1, brawlhallaId: 0, name: 'Alpha' },
  { slot: 2, brawlhallaId: 0, name: 'Bravo' },
]

const report = { build: 'dev-1', patches: ['11.00'], artFormat: null }

describe.skipIf(!connectionString)('replay jobs', () => {
  let database: TestDatabase
  let deps: ReplaysDeps & { objectStore: ReturnType<typeof createMemoryObjectStore> }
  const primaryPlayers = new Map<string, number>()

  beforeAll(async () => {
    database = await createTestDatabase({ label: 'replays_jobs', modules: replaysTestModules })
  }, 20_000)

  afterAll(async () => {
    await database?.drop()
  }, 20_000)

  beforeEach(async () => {
    // each test starts with an empty queue, so "the next job" is always one this test made
    await database.sql`TRUNCATE replays.art_jobs, replays.jobs, replays.match_uploads, replays.match_players, replays.matches, replays.uploads, replays.extracts, replays.replay_files`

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

  async function playerAccount(brawlhallaId: number | null): Promise<string> {
    const accountId = randomUUID()

    await database.sql`INSERT INTO accounts.users (id) VALUES (${accountId})`
    if (brawlhallaId) {
      primaryPlayers.set(accountId, brawlhallaId)
    }

    return accountId
  }

  async function uploadAs(accountId: string, bytes = fakeReplay().bytes, isOperator = false) {
    const [outcome] = await uploadReplays(deps, {
      accountId,
      isOperator,
      files: [new File([new Uint8Array(bytes)], 'a.replay')],
    })

    return outcome
  }

  async function uploadStatus(uploadId: string | null) {
    const [row] = await database.sql<Array<{ status: string; code: string | null }>>`
      SELECT status, rejection->>'code' AS code FROM replays.uploads WHERE id = ${uploadId as string}
    `

    return row
  }

  async function expireLease(jobId: string) {
    await database.sql`
      UPDATE replays.jobs SET lease_expires_at = clock_timestamp() - interval '1 second' WHERE id = ${jobId}
    `
  }

  function complete(claimed: Awaited<ReturnType<typeof claimJob>>, line = makeLine()) {
    return completeJob(deps, {
      jobId: claimed?.jobId as string,
      leaseToken: claimed?.leaseToken as string,
      line,
    })
  }

  async function failClaimed(code: JobFailureCode) {
    const claimed = await claimJob(deps, report)

    await failJob(deps, {
      jobId: claimed?.jobId as string,
      leaseToken: claimed?.leaseToken as string,
      code,
      message: 'refused for the test',
    })
  }

  test('claims the oldest parse job before any reparse job', async () => {
    const first = fakeReplay()

    await database.sql`INSERT INTO replays.replay_files (digest, byte_size) VALUES (${first.digest}, 64)`
    await database.sql`INSERT INTO replays.jobs (digest, kind) VALUES (${first.digest}, 'reparse')`
    await deps.objectStore.put(`replays/${first.hex}.replay`, first.bytes, 'application/octet-stream')
    await uploadAs(await playerAccount(1001))

    const claimed = await claimJob(deps, report)

    expect(claimed?.kind).toBe('parse')
    expect(claimed?.replayBytes[0]).toBe(0x78)
  })

  // a stored match of the worker's own build, so its claims queue no re-parse of their own
  async function queueReparse(options: { listedAt: string; patch?: string; uploader?: string }) {
    const { listedAt, patch = '11.00', uploader } = options
    const replay = fakeReplay()

    await database.sql`INSERT INTO replays.replay_files (digest, byte_size, patch) VALUES (${replay.digest}, 64, ${patch})`
    await deps.objectStore.put(`replays/${replay.hex}.replay`, replay.bytes, 'application/octet-stream')

    await database.sql`
      INSERT INTO replays.matches (digest, candidate_key, patch, format, build, map_id, map_name, mode_name, is_ranked,
        is_custom, has_teams, has_team_damage, duration_ms, is_reliable, failed_checks, unchecked, timeline_key,
        has_timeline, listed_at)
      VALUES (${replay.digest}, 'key', ${patch}, 1, ${report.build}, 1, 'Map', 'Stock', true, false, false, false, 1000,
        true, '[]', '[]', ${`lines/${replay.hex}`}, true, ${listedAt})
    `

    if (uploader) {
      await database.sql`
        WITH upload AS (
          INSERT INTO replays.uploads (account_id, digest, byte_size, status)
          VALUES (${uploader}, ${replay.digest}, 64, 'done') RETURNING id
        )
        INSERT INTO replays.match_uploads (match_id, upload_id)
        SELECT match.id, upload.id FROM upload, replays.matches AS match WHERE match.digest = ${replay.digest}
      `
    }

    await database.sql`INSERT INTO replays.jobs (digest, kind) VALUES (${replay.digest}, 'reparse')`

    return replay.digest
  }

  async function claimedDigests(count: number, claimReport: typeof report & { busyPatches?: string[] } = report) {
    const digests: Array<string | undefined> = []

    for (let index = 0; index < count; index++) {
      digests.push((await claimJob(deps, claimReport))?.digest)
    }

    return digests
  }

  test('an uploaded match is read again before a newer one nobody uploaded', async () => {
    const newer = await queueReparse({ listedAt: '2026-12-20T12:00:00Z' })
    const uploaded = await queueReparse({ listedAt: '2026-12-01T12:00:00Z', uploader: await playerAccount(1001) })

    expect(await claimedDigests(2)).toEqual([uploaded, newer])
  })

  test('of the matches nobody uploaded, the newest is read again first', async () => {
    const oldest = await queueReparse({ listedAt: '2026-12-01T12:00:00Z' })
    const newest = await queueReparse({ listedAt: '2026-12-20T12:00:00Z' })
    const between = await queueReparse({ listedAt: '2026-12-10T12:00:00Z' })

    expect(await claimedDigests(3)).toEqual([newest, between, oldest])
  })

  test('an upload and a replay api parse go before any re-parse, also of an uploaded match', async () => {
    const reparse = await queueReparse({ listedAt: '2026-12-20T12:00:00Z', uploader: await playerAccount(1001) })
    const extract = fakeReplay()

    await database.sql`INSERT INTO replays.replay_files (digest, byte_size) VALUES (${extract.digest}, 64)`
    await database.sql`INSERT INTO replays.jobs (digest, kind) VALUES (${extract.digest}, 'extract')`
    await deps.objectStore.put(`replays/${extract.hex}.replay`, extract.bytes, 'application/octet-stream')
    await uploadAs(await playerAccount(1002))

    const claimed = []

    for (let index = 0; index < 3; index++) {
      claimed.push(await claimJob(deps, report))
    }

    expect(claimed.map((job) => job?.kind)).toEqual(['parse', 'extract', 'reparse'])
    expect(claimed[2]?.digest).toBe(reparse)
  })

  // neither the first nor the last patch the worker names, nor the greatest as text, is its newest
  test('an older patch’s match is read again before newer ones of the newest patch', async () => {
    const severalPatches = { ...report, patches: ['10.09', '11.00', '9.05'] }
    const newest = await queueReparse({ listedAt: '2026-12-20T12:00:00Z' })
    const older = await queueReparse({ listedAt: '2026-11-01T12:00:00Z', patch: '10.09' })

    expect(await claimedDigests(2, severalPatches)).toEqual([older, newest])
  })

  test('claims at the same moment each take another re-parse, until none is left', async () => {
    const claimsAtOnce = 4
    const roundCount = 10
    const queued = []

    // two short, so the last round's four claims find two jobs
    for (let hour = 0; hour < roundCount * claimsAtOnce - 2; hour++) {
      queued.push(await queueReparse({ listedAt: new Date(Date.UTC(2026, 11, 1, hour)).toISOString() }))
    }

    const rounds = []

    // each round is another chance for two claims to meet on one job
    for (let round = 0; round < roundCount; round++) {
      const claims = await Promise.all(Array.from({ length: claimsAtOnce }, () => claimJob(deps, report)))

      rounds.push(claims.map((job) => job?.digest))
    }

    const lastRound = rounds.at(-1) ?? []
    const taken = rounds.flat().filter((digest) => digest !== undefined)

    expect(rounds.slice(0, -1).flat()).not.toContain(undefined)
    expect(lastRound.filter((digest) => digest === undefined)).toHaveLength(2)
    expect(taken.toSorted()).toEqual(queued.toSorted())
  })

  test('a claim passes over a re-parse another claim is taking', async () => {
    const taking = await queueReparse({ listedAt: '2026-12-20T12:00:00Z' })
    const next = await queueReparse({ listedAt: '2026-12-10T12:00:00Z' })

    const claimed = await database.sql.begin(async (transaction) => {
      await transaction`SELECT 1 FROM replays.jobs WHERE digest = ${taking} FOR UPDATE`

      // a claim that waits for this lock goes on only once the transaction ends
      const waited = Bun.sleep(2000).then(() => null)

      return Promise.race([claimJob(deps, report), waited])
    })

    expect(claimed?.digest).toBe(next)
  })

  test('a re-parse whose lease ran out is claimed again', async () => {
    const digest = await queueReparse({ listedAt: '2026-12-20T12:00:00Z' })
    const first = await claimJob(deps, report)

    expect(await claimJob(deps, report)).toBeNull()

    await expireLease(first?.jobId as string)

    expect(await claimJob(deps, report)).toMatchObject({ jobId: first?.jobId, digest, kind: 'reparse' })
  })

  test('an uploaded match of the newest patch is read again before an older patch’s nobody uploaded', async () => {
    const older = await queueReparse({ listedAt: '2026-12-01T12:00:00Z', patch: '10.09' })
    const uploaded = await queueReparse({ listedAt: '2026-12-01T12:00:00Z', uploader: await playerAccount(1001) })

    expect(await claimedDigests(2)).toEqual([uploaded, older])
  })

  test('a busy patch’s re-parse stays queued, also when its match was uploaded', async () => {
    const busy = { ...report, busyPatches: ['10.09'] }
    const uploader = await playerAccount(1001)
    const uploaded = await queueReparse({ listedAt: '2026-11-01T12:00:00Z', patch: '10.09', uploader })
    const newest = await queueReparse({ listedAt: '2026-12-20T12:00:00Z' })

    expect(await claimedDigests(2, busy)).toEqual([newest, undefined])
    expect(await claimedDigests(1)).toEqual([uploaded])
  })

  test('a re-parse of a patch the worker has replays waiting for stays queued, and an upload doesn’t', async () => {
    const busy = { ...report, busyPatches: ['9.05'] }
    const old = fakeReplay()

    await database.sql`INSERT INTO replays.replay_files (digest, byte_size, patch) VALUES (${old.digest}, 64, '9.05')`
    await database.sql`INSERT INTO replays.jobs (digest, kind) VALUES (${old.digest}, 'reparse')`
    await deps.objectStore.put(`replays/${old.hex}.replay`, old.bytes, 'application/octet-stream')

    expect(await claimJob(deps, busy)).toBeNull()

    await uploadAs(await playerAccount(1001))
    expect((await claimJob(deps, busy))?.kind).toBe('parse')
    expect((await claimJob(deps, report))?.kind).toBe('reparse')
  })

  test('a completed parse creates one match with its players and a timeline object', async () => {
    const replay = fakeReplay()
    const outcome = await uploadAs(await playerAccount(1001), replay.bytes)
    const claimed = await claimJob(deps, report)

    const result = await complete(claimed)

    expect(result).toBe('completed')

    const [match] = await database.sql<Array<{ id: string; build: string; timelineKey: string; players: number }>>`
      SELECT match.id, match.build, match.timeline_key AS "timelineKey",
        (SELECT count(*)::int FROM replays.match_players WHERE match_id = match.id) AS players
      FROM replays.matches AS match
    `

    expect(match).toMatchObject({ build: 'dev-1', players: 2 })
    expect(match?.timelineKey).toStartWith(`lines/${replay.hex}/dev-1-`)
    expect(deps.objectStore.keys()).toContain(match?.timelineKey)
    expect(await uploadStatus(outcome?.uploadId ?? null)).toEqual({ status: 'done', code: null })
  })

  async function storedScores(line: string): Promise<Array<number | null>> {
    await uploadAs(await playerAccount(null), fakeReplay().bytes, true)

    const claimed = await claimJob(deps, report)

    const result = await complete(claimed, line)

    expect(result).toBe('completed')

    const players = await database.sql<Array<{ score: number | null }>>`
      SELECT score FROM replays.match_players ORDER BY slot
    `

    return players.map((player) => player.score)
  }

  test('a stock match is stored without scores, which its line has none of', async () => {
    expect(await storedScores(makeLine())).toEqual([null, null])
  })

  test('a timed match keeps its players’ scores', async () => {
    expect(await storedScores(makeLine({ timed: true }))).toEqual([38, 38])
  })

  test('anyone’s upload becomes a match, with a linked player who isn’t in it or none at all', async () => {
    for (const player of [5555, null]) {
      const outcome = await uploadAs(await playerAccount(player))

      expect(await complete(await claimJob(deps, report))).toBe('completed')
      expect(await uploadStatus(outcome?.uploadId ?? null)).toEqual({ status: 'done', code: null })
    }
  })

  test('an upload refused when it still took a player of the match is taken when it is sent again', async () => {
    const replay = fakeReplay()
    const accountId = await playerAccount(5555)
    const refused = await uploadAs(accountId, replay.bytes)

    await complete(await claimJob(deps, report))

    // as such an upload was left: refused, without a match or its file
    await database.sql`DELETE FROM replays.matches`
    await database.sql`UPDATE replays.uploads SET status = 'rejected', rejection = '{"code":"not-your-match"}'`
    await database.sql`UPDATE replays.replay_files SET deleted_at = now()`
    await deps.objectStore.delete(`replays/${replay.hex}.replay`)

    expect(await uploadAs(accountId, replay.bytes)).toMatchObject({ uploadId: refused?.uploadId, status: 'queued' })
    expect(await complete(await claimJob(deps, report))).toBe('completed')
    expect(await uploadStatus(refused?.uploadId ?? null)).toEqual({ status: 'done', code: null })
  })

  test('an upload that waits for a site making the match private goes by what the site decided', async () => {
    const replay = fakeReplay()

    await uploadAs(await playerAccount(1001), replay.bytes)
    await complete(await claimJob(deps, report))

    const isLocked = Promise.withResolvers<void>()
    const mayFinish = Promise.withResolvers<void>()

    const site = database.sql.begin(async (transaction) => {
      await transaction`UPDATE replays.replay_files SET is_private = true WHERE digest = ${replay.digest}`
      isLocked.resolve()
      await mayFinish.promise
    })

    await isLocked.promise

    const upload = uploadAs(await playerAccount(5005), replay.bytes)

    await untilLockWait(database)
    mayFinish.resolve()
    await site

    expect(await upload).toMatchObject({ status: 'rejected', rejection: 'not-your-match' })
  })

  async function keepPrivate(digest: string): Promise<void> {
    await database.sql`UPDATE replays.replay_files SET is_private = true WHERE digest = ${digest}`
  }

  test('a private match turns away an uploader who isn’t in it, and the file goes when nobody else sent it', async () => {
    const replay = fakeReplay()
    const outcome = await uploadAs(await playerAccount(5555), replay.bytes)

    await keepPrivate(replay.digest)

    const claimed = await claimJob(deps, report)

    const result = await complete(claimed)

    expect(result).toBe('failed')
    expect(await uploadStatus(outcome?.uploadId ?? null)).toEqual({ status: 'rejected', code: 'not-your-match' })
    expect(deps.objectStore.keys()).not.toContain(`replays/${replay.hex}.replay`)

    const [matches] = await database.sql<Array<{ count: number }>>`SELECT count(*)::int AS count FROM replays.matches`

    expect(matches?.count).toBe(0)
  })

  test('an operator may upload a private match', async () => {
    const replay = fakeReplay()
    const outcome = await uploadAs(await playerAccount(null), replay.bytes, true)

    await keepPrivate(replay.digest)

    const claimed = await claimJob(deps, report)

    const result = await complete(claimed)

    expect(result).toBe('completed')
    expect((await uploadStatus(outcome?.uploadId ?? null))?.status).toBe('done')
  })

  test('a replay whose players have no id becomes a match of whoever uploads it', async () => {
    const replay = fakeReplay()
    const first = await uploadAs(await playerAccount(5555), replay.bytes)
    const claimed = await claimJob(deps, report)

    const result = await complete(claimed, makeLine({ patch: '9.05', players: namesOnly }))

    const second = await uploadAs(await playerAccount(7777), replay.bytes)

    expect(result).toBe('completed')
    expect((await uploadStatus(first?.uploadId ?? null))?.status).toBe('done')
    expect(second).toMatchObject({ status: 'done', rejection: null })
    expect(second?.matchId).toBeString()
  })

  test('a later upload of a parsed file joins its match at once, unless it is private and they aren’t in it', async () => {
    const replay = fakeReplay()
    const stranger = await playerAccount(7777)

    await uploadAs(await playerAccount(1001), replay.bytes)
    await complete(await claimJob(deps, report))
    await keepPrivate(replay.digest)

    const teammate = await uploadAs(await playerAccount(1002), replay.bytes)

    expect(teammate).toMatchObject({ status: 'done', rejection: null })
    expect(teammate?.matchId).toBeString()

    expect(await uploadAs(stranger, replay.bytes)).toMatchObject({
      status: 'rejected',
      rejection: 'not-your-match',
      matchId: null,
    })

    // once the match is public, the same file is worth sending again
    await database.sql`UPDATE replays.replay_files SET is_private = false`

    expect(await uploadAs(stranger, replay.bytes)).toMatchObject({ status: 'done', matchId: teammate?.matchId })
    expect(await claimJob(deps, report)).toBeNull()
  })

  test('a patch-not-supported failure is final and not retried', async () => {
    const outcome = await uploadAs(await playerAccount(1001))
    const claimed = await claimJob(deps, report)

    const failed = await failJob(deps, {
      jobId: claimed?.jobId as string,
      leaseToken: claimed?.leaseToken as string,
      code: 'patch-not-supported',
      message: 'replay version 260',
    })

    expect(failed).toBe(true)
    expect(await uploadStatus(outcome?.uploadId ?? null)).toEqual({ status: 'rejected', code: 'patch-not-supported' })
    expect(await claimJob(deps, report)).toBeNull()
  })

  test('a file refused for its patch is played when its uploader sends it again', async () => {
    const replay = fakeReplay()
    const accountId = await playerAccount(1001)

    await uploadAs(accountId, replay.bytes)
    await failClaimed('patch-not-supported')
    await database.sql`UPDATE replays.uploads SET created_at = clock_timestamp() - interval '2 days'`

    const again = await uploadAs(accountId, replay.bytes)

    const [sent] = await database.sql`
      SELECT 1 FROM replays.uploads WHERE created_at > clock_timestamp() - interval '1 minute'
    `

    expect(sent).toBeDefined()
    expect(again).toMatchObject({ status: 'queued', rejection: null, matchId: null })

    const claimed = await claimJob(deps, report)

    await complete(claimed)

    expect(await uploadStatus(again?.uploadId ?? null)).toEqual({ status: 'done', code: null })
  })

  test('a file refused for its patch joins the match somebody else made of it since', async () => {
    const replay = fakeReplay()
    const accountId = await playerAccount(1001)

    await uploadAs(accountId, replay.bytes)
    await failClaimed('patch-not-supported')
    await uploadAs(await playerAccount(1002), replay.bytes)

    const claimed = await claimJob(deps, report)

    await complete(claimed)

    expect(await uploadAs(accountId, replay.bytes)).toMatchObject({ status: 'done', rejection: null })
    expect(await claimJob(deps, report)).toBeNull()
  })

  test('a file refused because the worker failed is tried again when it is sent again', async () => {
    const replay = fakeReplay()
    const accountId = await playerAccount(1001)

    await uploadAs(accountId, replay.bytes)

    for (let attempt = 1; attempt <= 3; attempt++) {
      await failClaimed('worker-error')
    }

    expect(await claimJob(deps, report)).toBeNull()
    expect(await uploadAs(accountId, replay.bytes)).toMatchObject({ status: 'queued', rejection: null })
    expect(await claimJob(deps, report)).not.toBeNull()
  })

  test('a file refused for anything else stays refused when it is sent again', async () => {
    const replay = fakeReplay()
    const accountId = await playerAccount(1001)

    await uploadAs(accountId, replay.bytes)
    await failClaimed('unreadable')

    expect(await uploadAs(accountId, replay.bytes)).toMatchObject({ status: 'rejected' })
    expect(await claimJob(deps, report)).toBeNull()
  })

  test('an expired lease is claimed again, and fails with worker-error after 3 attempts', async () => {
    const outcome = await uploadAs(await playerAccount(1001))

    for (let attempt = 1; attempt <= 3; attempt++) {
      const claimed = await claimJob(deps, report)

      expect(claimed).not.toBeNull()
      await expireLease(claimed?.jobId as string)
    }

    expect(await claimJob(deps, report)).toBeNull()
    expect(await uploadStatus(outcome?.uploadId ?? null)).toEqual({ status: 'rejected', code: 'worker-error' })
  })

  test('a result after the lease expired is refused and stores nothing', async () => {
    await uploadAs(await playerAccount(1001))

    const claimed = await claimJob(deps, report)

    await expireLease(claimed?.jobId as string)

    const result = await complete(claimed)

    expect(result).toBe('lease-lost')
    expect(deps.objectStore.keys().filter((key) => key.startsWith('lines/'))).toEqual([])
  })

  test('renewing keeps a lease and releasing gives the job back without using an attempt', async () => {
    await uploadAs(await playerAccount(1001))

    const claimed = await claimJob(deps, report)

    expect(await renewLease(deps, claimed?.jobId as string, claimed?.leaseToken as string)).toBe(true)
    expect(await releaseJob(deps, claimed?.jobId as string, claimed?.leaseToken as string)).toBe(true)
    expect(await renewLease(deps, claimed?.jobId as string, claimed?.leaseToken as string)).toBe(false)

    const [job] = await database.sql<
      Array<{ status: string; attempts: number }>
    >`SELECT status, attempts FROM replays.jobs`

    expect(job).toEqual({ status: 'pending', attempts: 0 })
  })

  test('a re-parse replaces the stats and deletes the old timeline object', async () => {
    const replay = fakeReplay()

    await uploadAs(await playerAccount(1001), replay.bytes)

    const first = await claimJob(deps, report)

    await complete(first)

    await database.sql`INSERT INTO replays.jobs (digest, kind) VALUES (${replay.digest}, 'reparse')`

    const second = await claimJob(deps, { build: 'dev-2', patches: ['11.00'], artFormat: null })

    const result = await complete(second, makeLine({ isReliable: false }))

    expect(result).toBe('completed')

    const [match] = await database.sql<Array<{ id: string; build: string; isReliable: boolean }>>`
      SELECT id, build, is_reliable AS "isReliable" FROM replays.matches
    `

    expect(match).toMatchObject({ build: 'dev-2', isReliable: false })

    expect(deps.objectStore.keys().filter((key) => key.startsWith('lines/'))).toEqual([
      expect.stringContaining(`lines/${replay.hex}/dev-2-`),
    ])
  })

  test('a reparse keeps the time the match was first read', async () => {
    const replay = fakeReplay()

    await uploadAs(await playerAccount(1001), replay.bytes)

    const first = await claimJob(deps, report)

    await complete(first)

    await database.sql`UPDATE replays.matches SET parsed_at = '2026-01-02T03:04:05Z'`
    await database.sql`INSERT INTO replays.jobs (digest, kind) VALUES (${replay.digest}, 'reparse')`

    const second = await claimJob(deps, { build: 'dev-2', patches: ['11.00'], artFormat: null })

    await complete(second)

    const [match] = await database.sql<Array<{ parsedAt: Date }>>`SELECT parsed_at AS "parsedAt" FROM replays.matches`

    expect(match?.parsedAt.toISOString()).toBe('2026-01-02T03:04:05.000Z')
  })

  test('a teammate uploading the same file while it is being stored joins the match', async () => {
    const replay = fakeReplay()
    const owner = await playerAccount(1001)
    const teammate = await playerAccount(1002)

    await uploadAs(owner, replay.bytes)
    await keepPrivate(replay.digest)

    const claimed = await claimJob(deps, report)
    let teammateUpload: ReturnType<typeof uploadReplays> | null = null
    const accounts = deps.accounts

    // the teammate's upload starts while the worker's answer is being stored, and isn't waited for there. only a private
    // match asks who its uploaders are
    deps = {
      ...deps,
      accounts: {
        getPrimaryPlayerVerificationState: (accountId: string) => {
          teammateUpload ??= uploadReplays(
            { ...deps, accounts },
            { accountId: teammate, isOperator: false, files: [new File([new Uint8Array(replay.bytes)], 'b.replay')] },
          )

          return accounts.getPrimaryPlayerVerificationState(accountId)
        },
      } as unknown as Accounts,
    }

    await complete(claimed)

    const [outcome] = await (teammateUpload as unknown as ReturnType<typeof uploadReplays>)

    const [row] = await database.sql<Array<{ status: string }>>`
      SELECT status FROM replays.uploads WHERE account_id = ${teammate}
    `

    expect(row?.status).toBe('done')
    expect(outcome?.status).not.toBe('rejected')
  })

  test('a failure from an attempt whose lease was taken over in the meantime changes nothing', async () => {
    const upload = await uploadAs(await playerAccount(1001))
    const claimed = await claimJob(deps, report)
    const jobId = claimed?.jobId as string

    const takeoverMayFinish = Promise.withResolvers<void>()

    const rowLocked = Promise.withResolvers<void>()

    // a new claim holds the row while the old attempt's failure arrives, then gives the job a new lease
    const takeover = database.sql.begin(async (transaction) => {
      await transaction`SELECT 1 FROM replays.jobs WHERE id = ${jobId} FOR UPDATE`
      rowLocked.resolve()
      await takeoverMayFinish.promise
      await transaction`UPDATE replays.jobs SET lease_token = gen_random_uuid(), attempts = attempts + 1 WHERE id = ${jobId}`
    })

    await rowLocked.promise

    const failure = failJob(deps, {
      jobId,
      leaseToken: claimed?.leaseToken as string,
      code: 'game-error',
      message: 'from the old attempt',
    })

    await untilLockWait(database)
    takeoverMayFinish.resolve()
    await takeover

    expect(await failure).toBe(false)

    const [job] = await database.sql<Array<{ status: string }>>`SELECT status FROM replays.jobs WHERE id = ${jobId}`

    expect(job?.status).toBe('processing')
    expect((await uploadStatus(upload?.uploadId ?? null))?.status).not.toBe('rejected')
  })

  // a crash between failing the job and rejecting its uploads would leave them queued with no job to settle them
  async function whileRejectingUploadsFails(run: () => Promise<unknown>): Promise<void> {
    await database.sql.unsafe(`
      CREATE FUNCTION replays.refuse_rejection() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN RAISE EXCEPTION 'the upload could not be rejected'; END $$;
      CREATE TRIGGER refuse_rejection BEFORE UPDATE ON replays.uploads
        FOR EACH ROW EXECUTE FUNCTION replays.refuse_rejection();
    `)

    try {
      await run()
    } finally {
      await database.sql.unsafe('DROP FUNCTION replays.refuse_rejection() CASCADE')
    }
  }

  test('a job whose uploads could not be rejected has not failed either', async () => {
    const upload = await uploadAs(await playerAccount(1001))
    const claimed = await claimJob(deps, report)

    const failure = {
      jobId: claimed?.jobId as string,
      leaseToken: claimed?.leaseToken as string,
      code: 'game-error',
      message: 'bh-native exit 1',
    } as const

    await whileRejectingUploadsFails(async () => {
      await expect(failJob(deps, failure)).rejects.toThrow('the upload could not be rejected')
    })

    expect(await failJob(deps, failure)).toBe(true)
    expect(await uploadStatus(upload?.uploadId ?? null)).toEqual({ status: 'rejected', code: 'game-error' })
  })

  test('a job out of attempts is failed again when its uploads could not be rejected', async () => {
    const upload = await uploadAs(await playerAccount(1001))

    for (let attempt = 0; attempt < 3; attempt++) {
      const claimed = await claimJob(deps, report)

      await expireLease(claimed?.jobId as string)
    }

    await whileRejectingUploadsFails(async () => {
      await expect(claimJob(deps, report)).rejects.toThrow('the upload could not be rejected')
    })

    expect(await claimJob(deps, report)).toBeNull()
    expect(await uploadStatus(upload?.uploadId ?? null)).toEqual({ status: 'rejected', code: 'worker-error' })
  })

  test('an upload of the same file being recorded while its job fails is rejected too', async () => {
    const replay = fakeReplay()

    await uploadAs(await playerAccount(1001), replay.bytes)

    const claimed = await claimJob(deps, report)
    const teammate = await playerAccount(1002)

    const uploadMayFinish = Promise.withResolvers<void>()

    const fileLocked = Promise.withResolvers<void>()

    // what recording an upload does: it holds the file's row, and finds the running job so it queues none
    const recording = database.sql.begin(async (transaction) => {
      await transaction`SELECT 1 FROM replays.replay_files WHERE digest = ${replay.digest} FOR UPDATE`
      await transaction`INSERT INTO replays.uploads (account_id, digest, byte_size) VALUES (${teammate}, ${replay.digest}, 64)`
      fileLocked.resolve()
      await uploadMayFinish.promise
    })

    await fileLocked.promise

    const failure = failJob(deps, {
      jobId: claimed?.jobId as string,
      leaseToken: claimed?.leaseToken as string,
      code: 'game-error',
      message: 'bh-native exit 1',
    })

    await Promise.race([untilLockWait(database), failure])
    uploadMayFinish.resolve()
    await recording

    expect(await failure).toBe(true)

    const uploads = await database.sql<Array<{ status: string }>>`
      SELECT status FROM replays.uploads WHERE digest = ${replay.digest}
    `

    expect(uploads.map((upload) => upload.status)).toEqual(['rejected', 'rejected'])
  })

  test('an attempt that lost its lease mid-write leaves the timeline of the newer attempt alone', async () => {
    const replay = fakeReplay()

    await uploadAs(await playerAccount(1001), replay.bytes)

    const first = await claimJob(deps, report)

    await complete(first)

    await database.sql`INSERT INTO replays.jobs (digest, kind) VALUES (${replay.digest}, 'reparse')`

    // the old attempt's timeline write stalls until the newer attempt has stored its match
    const objectStore = deps.objectStore
    const oldWriteMayFinish = Promise.withResolvers<void>()

    const oldWriteStalled = Promise.withResolvers<void>()

    let isFirstTimelineWrite = true

    const stallingDeps: ReplaysDeps = {
      ...deps,
      objectStore: {
        ...objectStore,
        put: async (key, body, contentType) => {
          await objectStore.put(key, body, contentType)

          if (key.startsWith('lines/') && isFirstTimelineWrite) {
            isFirstTimelineWrite = false
            oldWriteStalled.resolve()
            await oldWriteMayFinish.promise
          }
        },
      },
    }

    const newBuild = { build: 'dev-2', patches: ['11.00'], artFormat: null }
    const old = await claimJob(deps, newBuild)

    const oldAnswer = completeJob(stallingDeps, {
      jobId: old?.jobId as string,
      leaseToken: old?.leaseToken as string,
      line: makeLine(),
    })

    await oldWriteStalled.promise
    await expireLease(old?.jobId as string)

    const newer = await claimJob(deps, newBuild)

    expect(await complete(newer)).toBe('completed')

    oldWriteMayFinish.resolve()

    expect(await oldAnswer).toBe('lease-lost')

    const [match] = await database.sql<Array<{ timelineKey: string }>>`
      SELECT timeline_key AS "timelineKey" FROM replays.matches
    `

    expect(deps.objectStore.keys()).toContain(match?.timelineKey)
  })

  // the same result can arrive twice, for example when a request is replayed on the way
  test('a result sent twice at the same moment leaves the match its line', async () => {
    const { objectStore } = deps
    let written = 0
    const bothWritten = Promise.withResolvers<void>()

    const waitingDeps: ReplaysDeps = {
      ...deps,
      objectStore: {
        ...objectStore,
        put: async (key, body, contentType) => {
          await objectStore.put(key, body, contentType)

          if (!key.startsWith('lines/')) {
            return
          }

          written++

          if (written === 2) {
            bothWritten.resolve()
          }

          await bothWritten.promise
        },
      },
    }

    await uploadAs(await playerAccount(1001))

    const claimed = await claimJob(deps, report)
    const result = { jobId: claimed?.jobId as string, leaseToken: claimed?.leaseToken as string, line: makeLine() }
    const answers = await Promise.all([completeJob(waitingDeps, result), completeJob(waitingDeps, result)])

    expect(answers.sort()).toEqual(['completed', 'lease-lost'])

    const [match] = await database.sql<Array<{ timelineKey: string }>>`
      SELECT timeline_key AS "timelineKey" FROM replays.matches
    `

    expect(objectStore.keys().filter((key) => key.startsWith('lines/'))).toEqual([match?.timelineKey])
  })
})

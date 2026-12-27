import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'bun:test'
import type { Accounts } from '@brawltome/accounts'
import type { TestDatabase } from '@brawltome/foundation/testing'
import { createTestDatabase, silentLogger } from '@brawltome/foundation/testing'
import { BuildAlreadySeenError, registerBuildReread } from '../build-rereads'
import { BuildCommandError, runBuildCommand } from '../build-rereads-cli'
import type { ReplaysDeps } from '../model'
import { noteWorkerReport } from '../worker-report'
import { fakeReplay } from './fixtures/replays'
import { createMemoryObjectStore, replaysTestModules, untilLockWait } from './testing'

const connectionString = process.env.DATABASE_URL

const newBuild = { build: 'dev-2', patches: ['11.00'], artFormat: null }

describe.skipIf(!connectionString)('the matches a new build reads again', () => {
  let database: TestDatabase
  let deps: ReplaysDeps

  beforeAll(async () => {
    database = await createTestDatabase({ label: 'replays_build_rereads', modules: replaysTestModules })
  }, 20_000)

  afterAll(async () => {
    await database?.drop()
  }, 20_000)

  beforeEach(async () => {
    await database.sql`
      TRUNCATE replays.art_jobs, replays.jobs, replays.match_uploads, replays.match_players, replays.matches,
        replays.uploads, replays.extracts, replays.replay_files, replays.worker_reports, replays.builds,
        replays.build_rereads
    `

    deps = {
      database,
      objectStore: createMemoryObjectStore(),
      artStore: null,
      accounts: {} as Accounts,
      logger: silentLogger,
    }
  })

  type StoredMatch = {
    hasTimeline?: boolean
    isReliable?: boolean
    isFileKept?: boolean
    build?: string
    hasLine?: boolean
  }

  async function storeMatch(options: StoredMatch = {}) {
    const { hasTimeline = true, isReliable = true, isFileKept = true, build = 'dev-1', hasLine = true } = options
    const { digest } = fakeReplay()
    const deletedAt = isFileKept ? null : new Date()

    await database.sql`
      INSERT INTO replays.replay_files (digest, byte_size, patch, deleted_at) VALUES (${digest}, 64, '11.00', ${deletedAt})
    `

    await database.sql`
      INSERT INTO replays.matches (digest, candidate_key, patch, format, build, map_id, map_name, mode_name, is_ranked,
        is_custom, has_teams, has_team_damage, duration_ms, is_reliable, failed_checks, unchecked, timeline_key,
        has_timeline)
      VALUES (${digest}, 'key', '11.00', 1, ${build}, 1, 'Map', 'Stock', true, false, false, false, 1000, ${isReliable},
        '[]', '[]', ${hasLine ? `lines/${digest}` : null}, ${hasTimeline})
    `

    return digest
  }

  async function queuedDigests(): Promise<string[]> {
    const jobs = await database.sql<Array<{ digest: string }>>`
      SELECT digest FROM replays.jobs WHERE kind = 'reparse' ORDER BY digest
    `

    return jobs.map((job) => job.digest)
  }

  function register(...args: string[]): Promise<void> {
    return runBuildCommand(args, { sql: database.sql, print: () => {} })
  }

  test('a build nobody registered reads every match again', async () => {
    const digests = [
      await storeMatch(),
      await storeMatch({ hasTimeline: false }),
      await storeMatch({ isReliable: false }),
    ]

    await noteWorkerReport(deps, newBuild)

    expect(await queuedDigests()).toEqual(digests.sort())
  })

  test('a build registered for all reads every match again', async () => {
    const digests = [await storeMatch(), await storeMatch({ hasTimeline: false })]

    await register('--build', 'dev-2', '--reread', 'all')
    await noteWorkerReport(deps, newBuild)

    expect(await queuedDigests()).toEqual(digests.sort())
  })

  test('a build registered for incomplete matches reads those without a timeline or with a failed check', async () => {
    await storeMatch()

    const withoutTimeline = await storeMatch({ hasTimeline: false })
    const unreliable = await storeMatch({ isReliable: false })

    await storeMatch({ hasTimeline: false, isFileKept: false })
    await register('--build', 'dev-2', '--reread', 'incomplete')
    await noteWorkerReport(deps, newBuild)

    expect(await queuedDigests()).toEqual([withoutTimeline, unreliable].sort())
  })

  test('a build registered for none reads nothing again, on later reports too', async () => {
    await storeMatch({ hasTimeline: false })
    await register('--build', 'dev-2', '--reread', 'none')
    await noteWorkerReport(deps, newBuild)
    await noteWorkerReport(deps, newBuild)

    expect(await queuedDigests()).toEqual([])
  })

  test('a match one build skipped is read again by the next build that reads them all', async () => {
    const digest = await storeMatch()

    await register('--build', 'dev-2', '--reread', 'none')
    await noteWorkerReport(deps, newBuild)
    await noteWorkerReport(deps, { ...newBuild, build: 'dev-3' })

    expect(await queuedDigests()).toEqual([digest])
  })

  test('the last scope registered for a build counts, and only for that build', async () => {
    const digest = await storeMatch()

    await register('--build', 'dev-2', '--reread', 'all')
    await register('--build', 'dev-2', '--reread', 'none')
    await noteWorkerReport(deps, newBuild)

    expect(await queuedDigests()).toEqual([])

    await register('--build', 'dev-3', '--reread', 'none')
    await noteWorkerReport(deps, { ...newBuild, build: 'dev-4' })

    expect(await queuedDigests()).toEqual([digest])
  })

  test('refuses a build the worker reported before', async () => {
    await noteWorkerReport(deps, newBuild)

    await expect(registerBuildReread(database.sql, 'dev-2', 'none')).rejects.toThrow(BuildAlreadySeenError)
    expect(await database.sql`SELECT 1 FROM replays.build_rereads`).toHaveLength(0)
  })

  test('refuses a build whose first report is queueing its matches at that moment', async () => {
    const reported = Promise.withResolvers<void>()
    const mayCommit = Promise.withResolvers<void>()

    const report = database.sql.begin(async (transaction) => {
      await transaction`INSERT INTO replays.builds (build) VALUES ('dev-2')`
      reported.resolve()
      await mayCommit.promise
    })

    await reported.promise

    const registered = registerBuildReread(database.sql, 'dev-2', 'none').catch((error: unknown) => error)

    try {
      await untilLockWait(database)
    } finally {
      mayCommit.resolve()
      await report
    }

    expect(await registered).toBeInstanceOf(BuildAlreadySeenError)
    expect(await database.sql`SELECT 1 FROM replays.build_rereads`).toHaveLength(0)
  })

  test('says what it registered beside the newest build the worker reported', async () => {
    const printed: string[] = []

    await noteWorkerReport(deps, { ...newBuild, build: 'dev-1-pgo' })

    await runBuildCommand(['--build', 'dev-2', '--reread', 'none'], {
      sql: database.sql,
      print: (line) => printed.push(line),
    })

    expect(printed).toEqual(['dev-2 will read again: none', 'the newest build the worker reported: dev-1-pgo'])
  })

  async function rereadBehind(...args: string[]): Promise<string[]> {
    const printed: string[] = []

    await runBuildCommand(['--reread-behind', ...args], { sql: database.sql, print: (line) => printed.push(line) })

    return printed
  }

  // dev-2 reads nothing on its own, as a build registered for none
  async function reportBuildReadingNothing(): Promise<void> {
    await register('--build', 'dev-2', '--reread', 'none')
    await noteWorkerReport(deps, newBuild)
  }

  test('reread-behind queues the matches the newest build did not read and whose file and line are kept', async () => {
    const behind = [await storeMatch(), await storeMatch({ hasTimeline: false })]

    await storeMatch({ build: 'dev-2' })
    await storeMatch({ hasLine: false })
    await storeMatch({ isFileKept: false })
    await reportBuildReadingNothing()

    expect(await rereadBehind()).toEqual([
      'the newest build the worker reported: dev-2',
      'matches queued to read again: 2',
    ])

    expect(await queuedDigests()).toEqual(behind.sort())
  })

  test('reread-behind leaves a match alone that a job waits for already', async () => {
    const waiting = await storeMatch()

    await reportBuildReadingNothing()
    await database.sql`INSERT INTO replays.jobs (digest, kind) VALUES (${waiting}, 'parse')`

    expect(await rereadBehind()).toContain('matches queued to read again: 0')

    const jobs = await database.sql<Array<{ kind: string }>>`SELECT kind FROM replays.jobs WHERE digest = ${waiting}`

    expect(jobs.map((job) => job.kind)).toEqual(['parse'])
  })

  test('reread-behind with --dry-run counts what it would queue and writes nothing', async () => {
    await storeMatch()
    await storeMatch()
    await reportBuildReadingNothing()

    expect(await rereadBehind('--dry-run')).toEqual([
      'the newest build the worker reported: dev-2',
      'matches it would queue: 2',
    ])

    expect(await queuedDigests()).toEqual([])
  })

  test('reread-behind run twice queues nothing the second time', async () => {
    await storeMatch()
    await reportBuildReadingNothing()

    expect(await rereadBehind()).toContain('matches queued to read again: 1')
    expect(await rereadBehind()).toContain('matches queued to read again: 0')
    expect(await queuedDigests()).toHaveLength(1)
  })

  test('reread-behind queues a match again whose re-read failed, as it keeps its old build', async () => {
    const failed = await storeMatch()

    await reportBuildReadingNothing()
    await rereadBehind()

    await database.sql`
      UPDATE replays.jobs SET status = 'failed', failure = '{"code": "game-error"}' WHERE digest = ${failed}
    `

    expect(await rereadBehind()).toContain('matches queued to read again: 1')

    const jobs = await database.sql<Array<{ status: string }>>`
      SELECT status FROM replays.jobs WHERE digest = ${failed} ORDER BY created_at
    `

    expect(jobs.map((job) => job.status)).toEqual(['failed', 'pending'])
  })

  test('reread-behind goes by the build the worker reported last', async () => {
    await storeMatch({ build: 'dev-2' })
    await reportBuildReadingNothing()
    await register('--build', 'dev-3', '--reread', 'none')
    await noteWorkerReport(deps, { ...newBuild, build: 'dev-3' })

    expect(await rereadBehind('--dry-run')).toEqual([
      'the newest build the worker reported: dev-3',
      'matches it would queue: 1',
    ])
  })

  test('reread-behind refuses before the worker reported any build', async () => {
    await storeMatch()

    await expect(rereadBehind()).rejects.toThrow(BuildCommandError)
    expect(await queuedDigests()).toEqual([])
  })

  test.each([
    [[]],
    [['--build', 'dev-2']],
    [['--build', 'dev-2', '--reread', 'some']],
    [['--build', 'dev-2', '--scope', 'none']],
    [['--build', '../dev-2', '--reread', 'none']],
    [['--build', 'dev-2', '--reread', 'none', '--force']],
    [['--reread-behind', '--force']],
    [['--reread-behind', '--dry-run', '--dry-run']],
    [['--dry-run', '--reread-behind']],
  ])('refuses the arguments %j', async (args) => {
    await expect(register(...args)).rejects.toThrow(BuildCommandError)
    expect(await database.sql`SELECT 1 FROM replays.build_rereads`).toHaveLength(0)
  })
})

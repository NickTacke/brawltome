import { afterAll, beforeAll, beforeEach, describe, expect, mock, test } from 'bun:test'
import { randomUUID } from 'node:crypto'
import type { Accounts } from '@brawltome/accounts'
import { accountsTestModules } from '@brawltome/accounts/testing'
import type { TestDatabase } from '@brawltome/foundation/testing'
import { createTestDatabase, silentLogger } from '@brawltome/foundation/testing'
import { replaysModule } from '../index'
import type { WorkerReport } from '../jobs'
import { claimJob, completeJob } from '../jobs'
import { fillMatchLists } from '../match-list-upkeep'
import type { ReplaysDeps } from '../model'
import { createMemoryObjectStore } from '../testing'
import { uploadReplays } from '../upload'
import { brokenLine, insightLine, timedLine } from './fixtures/insight-lines'
import { fakeReplay } from './fixtures/replays'

const connectionString = process.env.DATABASE_URL
const report: WorkerReport = { build: 'dev-1', patches: ['11.00'], artFormat: null }

describe.skipIf(!connectionString)('what the match lists keep with a match', () => {
  let database: TestDatabase
  let deps: ReplaysDeps & { objectStore: ReturnType<typeof createMemoryObjectStore> }

  beforeAll(async () => {
    database = await createTestDatabase({ label: 'replays_upkeep', modules: [...accountsTestModules, replaysModule] })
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
    // the upkeep just ran, so a claim starts it only in a test that says so
    await database.sql`UPDATE replays.maintenance SET last_run_at = clock_timestamp()`

    deps = {
      database,
      objectStore: createMemoryObjectStore(),
      artStore: null,
      accounts: {} as Accounts,
      logger: silentLogger,
    }
  })

  async function complete(line: string): Promise<void> {
    const claimed = await claimJob(deps, report)

    const outcome = await completeJob(deps, {
      jobId: claimed?.jobId as string,
      leaseToken: claimed?.leaseToken as string,
      line,
    })

    expect(outcome).toBe('completed')
  }

  // an operator's upload, parsed into a match
  async function parsedMatch(line = insightLine()): Promise<string> {
    const accountId = randomUUID()

    await database.sql`INSERT INTO accounts.users (id) VALUES (${accountId})`

    const files = [new File([new Uint8Array(fakeReplay().bytes)], 'a.replay')]
    const [upload] = await uploadReplays(deps, { accountId, isOperator: true, files })

    await complete(line)

    const [match] = await database.sql<Array<{ id: string }>>`
      SELECT match_id AS id FROM replays.match_uploads WHERE upload_id = ${upload?.uploadId as string}
    `

    return match?.id
  }

  async function reparse(matchId: string, line: string): Promise<void> {
    await database.sql`
      INSERT INTO replays.jobs (digest, kind) SELECT digest, 'reparse' FROM replays.matches WHERE id = ${matchId}
    `

    await complete(line)
  }

  // as text, so json's own null (landed none) reads apart from a null column (not worked out)
  async function stringsOf(matchId: string): Promise<Array<string | null>> {
    const players = await database.sql<Array<{ bestString: string | null }>>`
      SELECT coalesce(best_string->>'damage', best_string::text) AS "bestString" FROM replays.match_players
      WHERE match_id = ${matchId} ORDER BY slot
    `

    return players.map((player) => player.bestString)
  }

  async function matchOf(matchId: string) {
    const [match] = await database.sql<Array<{ queue: string | null; tries: number }>>`
      SELECT list_queue AS queue, best_string_tries AS tries FROM replays.matches WHERE id = ${matchId}
    `

    return match
  }

  // a match as a release from before the lists had their own fields leaves it
  async function forget(...matchIds: string[]): Promise<void> {
    for (const matchId of matchIds) {
      await database.sql`UPDATE replays.match_players SET best_string = NULL WHERE match_id = ${matchId}`
      await database.sql`UPDATE replays.matches SET list_queue = NULL, best_string_tries = 0 WHERE id = ${matchId}`
    }
  }

  // neither its stored insights nor its line can be read again
  async function loseLine(matchId: string): Promise<void> {
    const [match] = await database.sql<Array<{ timelineKey: string }>>`
      SELECT timeline_key AS "timelineKey" FROM replays.matches WHERE id = ${matchId}
    `

    await deps.objectStore.delete(match?.timelineKey)

    for (const key of deps.objectStore.keys().filter((stored) => stored.startsWith(`insights/${matchId}/`))) {
      await deps.objectStore.delete(key)
    }
  }

  test('a match has its queue and its players’ best strings as soon as it is stored', async () => {
    const matchId = await parsedMatch()

    expect(await stringsOf(matchId)).toEqual(['44', '55'])
    expect(await matchOf(matchId)).toEqual({ queue: '1v1', tries: 0 })
    expect((await matchOf(await parsedMatch(insightLine('doubles-a'))))?.queue).toBe('2v2')
  })

  test('players of a match without insights landed none, which is not the same as not worked out', async () => {
    const matchId = await parsedMatch(timedLine())

    expect(await stringsOf(matchId)).toEqual(['null', 'null'])

    await fillMatchLists(deps)

    expect((await matchOf(matchId))?.tries).toBe(0)
  })

  test('a match from before is filled in', async () => {
    const matchId = await parsedMatch()

    await forget(matchId)
    await fillMatchLists(deps)

    expect(await stringsOf(matchId)).toEqual(['44', '55'])
    expect(await matchOf(matchId)).toEqual({ queue: '1v1', tries: 1 })
  })

  test('five matches are filled in a run, and the runs go on until none is left', async () => {
    const matchIds = []

    for (let index = 0; index < 6; index++) {
      matchIds.push(await parsedMatch())
    }

    await forget(...matchIds)
    await fillMatchLists(deps)

    const isFilled = async (matchId: string) => (await stringsOf(matchId))[0] !== null
    const afterOne = await Promise.all(matchIds.map(isFilled))

    expect(afterOne.filter(Boolean)).toHaveLength(5)

    await fillMatchLists(deps)

    expect(await Promise.all(matchIds.map(isFilled))).toEqual(matchIds.map(() => true))
  })

  test('matches that can’t be read don’t hold up the others and are given up after three tries', async () => {
    const older = await parsedMatch()
    const unreadable = []

    // newer than the good one and enough for a whole run, so they go first
    for (let index = 0; index < 5; index++) {
      unreadable.push(await parsedMatch())
    }

    await forget(older, ...unreadable)

    for (const matchId of unreadable) {
      await loseLine(matchId)
    }

    const logger = { error: mock(() => undefined) }

    deps = { ...deps, logger }

    await fillMatchLists(deps)
    expect(await stringsOf(older)).toEqual([null, null])

    await fillMatchLists(deps)
    expect(await stringsOf(older)).toEqual(['44', '55'])

    for (let run = 0; run < 5; run++) {
      await fillMatchLists(deps)
    }

    for (const matchId of unreadable) {
      expect(await matchOf(matchId)).toEqual({ queue: '1v1', tries: 3 })
      expect(await stringsOf(matchId)).toEqual([null, null])
    }

    expect(logger.error).toHaveBeenCalledTimes(unreadable.length * 3)
  })

  test('a claim starts the upkeep, at most once a minute', async () => {
    const first = await parsedMatch()

    await forget(first)
    await claimJob(deps, report)
    expect(await stringsOf(first)).toEqual([null, null])

    await database.sql`
      UPDATE replays.maintenance SET last_run_at = clock_timestamp() - interval '2 minutes' WHERE name = 'match-lists'
    `

    await claimJob(deps, report)
    expect(await stringsOf(first)).toEqual(['44', '55'])

    await forget(first)
    await claimJob(deps, report)
    expect(await stringsOf(first)).toEqual([null, null])
  })

  test('a reparse works the best strings out again', async () => {
    const matchId = await parsedMatch()

    await database.sql`UPDATE replays.match_players SET best_string = '{"damage":1,"moves":[]}'`
    await database.sql`UPDATE replays.matches SET best_string_tries = 3`

    await reparse(matchId, insightLine())

    expect(await stringsOf(matchId)).toEqual(['44', '55'])
    expect(await matchOf(matchId)).toEqual({ queue: '1v1', tries: 0 })
  })

  test('a reparse whose insights fail keeps the best strings there were', async () => {
    const matchId = await parsedMatch()

    for (const key of deps.objectStore.keys().filter((stored) => stored.startsWith('insights/'))) {
      await deps.objectStore.delete(key)
    }

    await reparse(matchId, brokenLine())

    expect(await stringsOf(matchId)).toEqual(['44', '55'])
  })

  test('a reparse keeps none for a player who landed none, and leaves an unknown one for the upkeep', async () => {
    const matchId = await parsedMatch()

    await database.sql`UPDATE replays.match_players SET best_string = 'null' WHERE slot = 1`
    await database.sql`UPDATE replays.match_players SET best_string = NULL WHERE slot = 2`
    await database.sql`UPDATE replays.matches SET best_string_tries = 3`

    for (const key of deps.objectStore.keys().filter((stored) => stored.startsWith('insights/'))) {
      await deps.objectStore.delete(key)
    }

    await reparse(matchId, brokenLine())

    expect(await stringsOf(matchId)).toEqual(['null', null])
    expect((await matchOf(matchId))?.tries).toBe(0)
  })

  test('a merged match is left alone', async () => {
    const survivor = await parsedMatch()
    const merged = await parsedMatch()

    await forget(merged)
    await database.sql`UPDATE replays.matches SET merged_into = ${survivor} WHERE id = ${merged}`
    await fillMatchLists(deps)

    expect(await stringsOf(merged)).toEqual([null, null])
  })
})

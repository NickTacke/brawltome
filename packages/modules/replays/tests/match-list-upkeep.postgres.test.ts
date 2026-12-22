import { afterAll, beforeAll, beforeEach, describe, expect, mock, test } from 'bun:test'
import { randomUUID } from 'node:crypto'
import type { Accounts } from '@brawltome/accounts'
import { accountsTestModules } from '@brawltome/accounts/testing'
import type { TestDatabase } from '@brawltome/foundation/testing'
import { createTestDatabase, silentLogger } from '@brawltome/foundation/testing'
import { tryBestStrings } from '../best-strings'
import { replaysModule } from '../index'
import type { WorkerReport } from '../jobs'
import { claimJob, completeJob, createReplayJobs } from '../jobs'
import { fillMatchLists } from '../match-list-upkeep'
import type { ReplaysDeps } from '../model'
import { createMemoryObjectStore } from '../testing'
import { uploadReplays } from '../upload'
import { brokenLine, insightLine, timedLine } from './fixtures/insight-lines'
import { fakeReplay } from './fixtures/replays'

const connectionString = process.env.DATABASE_URL
const readPatchNotes = async () => []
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

  async function queueReparse(matchId: string): Promise<void> {
    await database.sql`
      INSERT INTO replays.jobs (digest, kind) SELECT digest, 'reparse' FROM replays.matches WHERE id = ${matchId}
    `
  }

  async function reparse(matchId: string, line: string): Promise<void> {
    await queueReparse(matchId)
    await complete(line)
  }

  async function letAMinutePass(): Promise<void> {
    await database.sql`
      UPDATE replays.maintenance SET last_run_at = last_run_at - interval '2 minutes' WHERE name = 'match-lists'
    `
  }

  async function letAnHourPass(): Promise<void> {
    await database.sql`UPDATE replays.matches SET best_string_tried_at = best_string_tried_at - interval '61 minutes'`
  }

  // the claim doesn't wait for the upkeep, so a test has to
  async function untilFilled(matchId: string): Promise<void> {
    while ((await stringsOf(matchId)).includes(null)) {
      await Bun.sleep(10)
    }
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
    const [match] = await database.sql<Array<{ queue: string | null; isTried: boolean }>>`
      SELECT list_queue AS queue, best_string_tried_at IS NOT NULL AS "isTried" FROM replays.matches WHERE id = ${matchId}
    `

    return match
  }

  // a match as a release from before the lists had their own fields leaves it
  async function forget(...matchIds: string[]): Promise<void> {
    for (const matchId of matchIds) {
      await database.sql`UPDATE replays.match_players SET best_string = NULL WHERE match_id = ${matchId}`

      await database.sql`
        UPDATE replays.matches SET list_queue = NULL, best_string_timeline_key = NULL, best_string_tried_at = NULL
        WHERE id = ${matchId}
      `
    }
  }

  // neither its stored insights nor its line can be read again
  async function loseLine(matchId: string): Promise<void> {
    const [match] = await database.sql<Array<{ timelineKey: string }>>`
      SELECT timeline_key AS "timelineKey" FROM replays.matches WHERE id = ${matchId}
    `

    await deps.objectStore.delete(match?.timelineKey)

    await loseInsights(matchId)
  }

  // the stored insights of one match, or of all of them
  async function loseInsights(matchId = ''): Promise<void> {
    for (const key of deps.objectStore.keys().filter((stored) => stored.startsWith(`insights/${matchId}`))) {
      await deps.objectStore.delete(key)
    }
  }

  test('a match has its queue and its players’ best strings as soon as it is stored', async () => {
    const matchId = await parsedMatch()

    expect(await stringsOf(matchId)).toEqual(['44', '55'])
    expect(await matchOf(matchId)).toEqual({ queue: '1v1', isTried: false })
    expect((await matchOf(await parsedMatch(insightLine('doubles-a'))))?.queue).toBe('2v2')
  })

  test('players of a match without insights landed none, which is not the same as not worked out', async () => {
    const matchId = await parsedMatch(timedLine())

    expect(await stringsOf(matchId)).toEqual(['null', 'null'])

    await fillMatchLists(deps)

    expect((await matchOf(matchId))?.isTried).toBe(false)
  })

  test('a match from before is filled in', async () => {
    const matchId = await parsedMatch()

    await forget(matchId)
    await fillMatchLists(deps)

    expect(await stringsOf(matchId)).toEqual(['44', '55'])
    expect(await matchOf(matchId)).toEqual({ queue: '1v1', isTried: true })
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

  test('matches that can’t be read don’t hold up the others', async () => {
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
    expect(logger.error).toHaveBeenCalledTimes(5)

    await fillMatchLists(deps)
    expect(await stringsOf(older)).toEqual(['44', '55'])

    // each had its try this hour
    await fillMatchLists(deps)
    expect(logger.error).toHaveBeenCalledTimes(5)
  })

  test('a match is tried again every hour, however long the store was away', async () => {
    const matchId = await parsedMatch()
    const { objectStore } = deps

    await forget(matchId)
    deps = { ...deps, objectStore: { ...objectStore, get: () => Promise.reject(new Error('the store is away')) } }

    for (let run = 0; run < 5; run++) {
      await fillMatchLists(deps)
      await letAnHourPass()
    }

    expect(await stringsOf(matchId)).toEqual([null, null])

    deps = { ...deps, objectStore }
    await fillMatchLists(deps)

    expect(await stringsOf(matchId)).toEqual(['44', '55'])
  })

  test('a try ends when the store doesn’t answer', async () => {
    const matchId = await parsedMatch()
    const logger = { error: mock(() => undefined) }
    const noAnswer = Promise.withResolvers<never>()
    const silentStore = { ...deps.objectStore, get: () => noAnswer.promise }

    await tryBestStrings({ ...deps, logger, objectStore: silentStore }, matchId, 20)

    expect(logger.error).toHaveBeenCalledTimes(1)
  })

  test('best strings worked out from a line that a reparse replaced meanwhile are not stored', async () => {
    const matchId = await parsedMatch()

    await forget(matchId)
    await loseInsights()

    const { objectStore } = deps
    const lineRead = Promise.withResolvers<void>()
    const reparsed = Promise.withResolvers<void>()

    const slowStore = {
      ...objectStore,
      get: async (key: string) => {
        const bytes = await objectStore.get(key)

        if (key.startsWith('lines/')) {
          lineRead.resolve()
          await reparsed.promise
        }

        return bytes
      },
    }

    const slowFill = fillMatchLists({ ...deps, objectStore: slowStore })

    await lineRead.promise
    await reparse(matchId, insightLine('duel-b'))

    const ofNewLine = await stringsOf(matchId)

    reparsed.resolve()
    await slowFill

    expect(ofNewLine).not.toEqual(['44', '55'])
    expect(ofNewLine).not.toContain(null)
    expect(await stringsOf(matchId)).toEqual(ofNewLine)
  })

  test('a claim starts the upkeep, at most once a minute', async () => {
    const { claim } = createReplayJobs({ ...deps, readPatchNotes })
    const first = await parsedMatch()

    await forget(first)
    await claim(report)
    await Bun.sleep(100)
    expect(await stringsOf(first)).toEqual([null, null])

    await letAMinutePass()
    await claim(report)
    await untilFilled(first)
    expect(await stringsOf(first)).toEqual(['44', '55'])
  })

  test('a claim is answered while the upkeep still waits for the store', async () => {
    const waiting = await parsedMatch()
    const { objectStore } = deps
    const asked = Promise.withResolvers<void>()
    const answer = Promise.withResolvers<void>()

    await forget(waiting)
    await queueReparse(waiting)
    await letAMinutePass()

    const slowStore = {
      ...objectStore,
      get: async (key: string) => {
        if (!key.startsWith('replays/')) {
          asked.resolve()
          await answer.promise
        }

        return objectStore.get(key)
      },
    }

    const claimed = await createReplayJobs({ ...deps, objectStore: slowStore, readPatchNotes }).claim(report)

    expect(claimed?.kind).toBe('reparse')
    await asked.promise
    expect(await stringsOf(waiting)).toEqual([null, null])

    answer.resolve()
    await untilFilled(waiting)
  })

  test('a reparse works the best strings out again', async () => {
    const matchId = await parsedMatch()

    await database.sql`UPDATE replays.match_players SET best_string = '{"damage":1,"moves":[]}'`
    await database.sql`UPDATE replays.matches SET best_string_tried_at = clock_timestamp()`

    await reparse(matchId, insightLine())

    expect(await stringsOf(matchId)).toEqual(['44', '55'])
    expect(await matchOf(matchId)).toEqual({ queue: '1v1', isTried: false })
  })

  test('a reparse whose insights fail keeps the best strings there were until the upkeep works them out', async () => {
    const matchId = await parsedMatch()
    const { objectStore } = deps

    await loseInsights()

    // the parse itself reads nothing under lines/, only the insights after it do
    const get = (key: string) =>
      key.startsWith('lines/') ? Promise.reject(new Error('the store is away')) : objectStore.get(key)

    deps = { ...deps, objectStore: { ...objectStore, get } }
    await reparse(matchId, insightLine('duel-b'))

    expect(await stringsOf(matchId)).toEqual(['44', '55'])

    deps = { ...deps, objectStore }
    await fillMatchLists(deps)

    const ofNewLine = await stringsOf(matchId)

    expect(ofNewLine).not.toEqual(['44', '55'])
    expect(ofNewLine).not.toContain(null)
  })

  test('a reparse keeps none for a player who landed none, and leaves an unknown one for the upkeep', async () => {
    const matchId = await parsedMatch()

    await database.sql`UPDATE replays.match_players SET best_string = 'null' WHERE slot = 1`
    await database.sql`UPDATE replays.match_players SET best_string = NULL WHERE slot = 2`

    await loseInsights()

    await reparse(matchId, brokenLine())

    expect(await stringsOf(matchId)).toEqual(['null', null])
    expect((await matchOf(matchId))?.isTried).toBe(false)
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

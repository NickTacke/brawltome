import { afterAll, beforeAll, beforeEach, describe, expect, mock, test } from 'bun:test'
import type { ModuleLogger } from '@brawltome/foundation'
import type { TestDatabase } from '@brawltome/foundation/testing'
import { createTestDatabase, silentLogger } from '@brawltome/foundation/testing'
import { playerModule } from '@brawltome/player'
import { queueModule, SourceAdmissionLimitedError } from '@brawltome/queue'
import { runJobOnce } from '@brawltome/queue/testing'
import { readStoredEsports } from '../../db/read-stored-esports'
import { saveEventSets } from '../../db/save-event-sets'
import { saveRefresh } from '../../db/save-refresh'
import { esportsModule } from '../../index'
import { enqueueEsportsSetsBackfill } from '../../jobs/enqueue-esports-jobs'
import { esportsRefreshContract } from '../../jobs/esports-refresh-contract'
import { createEsportsRefreshJob } from '../../jobs/esports-refresh-job'
import {
  BrawltoolsHttpError,
  BrawltoolsNetworkError,
  BrawltoolsRateLimitError,
  BrawltoolsResponseError,
} from '../../source/brawltools-client'
import { match, placement, powerRanking } from '../domain/builders'
import type { BrawltoolsAnswers } from './job-harness'
import {
  answers,
  createQueue,
  createSourceAdmission,
  enqueue,
  rawPlacement,
  readOperation,
  stubClient,
} from './job-harness'

const brawlhallaId = 4242
const player = { playerId: 77, name: 'Ember', brawlhallaId }
const dayMs = 24 * 60 * 60 * 1000

let database: TestDatabase

beforeAll(async () => {
  database = await createTestDatabase({ label: 'esports_refresh', modules: [queueModule, playerModule, esportsModule] })
}, 20_000)

afterAll(async () => {
  await database?.drop()
}, 20_000)

beforeEach(async () => {
  await database.sql`TRUNCATE esports.players, esports.placements, esports.event_sets`
  await database.sql`DELETE FROM queue.attempts`
  await database.sql`DELETE FROM queue.operations`
})

function daysAgo(days: number): Date {
  return new Date(Date.now() - days * dayMs)
}

type QueuedBackfill = { status: string; dedupeKey: string; resourceKey: string | null; workClass: string }

async function readBackfills(): Promise<QueuedBackfill[]> {
  return database.sql<QueuedBackfill[]>`
    SELECT status, dedupe_key AS "dedupeKey", resource_key AS "resourceKey", work_class AS "workClass"
    FROM queue.operations WHERE kind = 'esports-sets-backfill'
  `
}

async function readLastError(kind: string): Promise<string | undefined> {
  const [operation] = await database.sql<Array<{ message: string }>>`
    SELECT last_error->>'message' AS message FROM queue.operations WHERE kind = ${kind}
  `

  return operation?.message
}

const linkedStub = () => answers({ player, placements: { 1: [rawPlacement('solo', 1, daysAgo(3))], 2: [] } })

async function runRefresh(stub: BrawltoolsAnswers, logger: ModuleLogger = silentLogger) {
  const calls: string[] = []
  const backfills: number[] = []
  const { sourceAdmission, admitted, pauses } = createSourceAdmission()

  const job = createEsportsRefreshJob({
    database,
    logger,
    createClient: stubClient(stub, calls),
    enqueueBackfill: async (id) => {
      backfills.push(id)
    },
  })

  await enqueue(database, esportsRefreshContract, brawlhallaId)

  const outcome = await runJobOnce(createQueue(database, job), job, { sourceAdmission })

  return { outcome, calls, backfills, admitted, pauses }
}

describe('esports refresh job', () => {
  test('refresh stores none on a 404 and makes no other call', async () => {
    const { outcome, calls, admitted, backfills } = await runRefresh(answers({ player: null }))

    const { row } = await readStoredEsports(database, brawlhallaId)

    expect(outcome).toBe('succeeded')
    expect(calls).toEqual(['player'])
    expect(admitted).toEqual(['brawltools'])
    expect(row?.link).toBe('none')
    expect(backfills).toEqual([])
  })

  test('refresh stores pr, placements and legends for a linked player', async () => {
    const pr1v1 = powerRanking({ earnings: 1200, rank: 14, region: 'EU' })
    const pr2v2 = powerRanking({ earnings: 1200, rank: 30, region: 'EU' })

    const stub = answers({
      player,
      pr: { 1: pr1v1, 2: pr2v2 },
      placements: { 1: [rawPlacement('solo/1v1', 3, daysAgo(30))], 2: [rawPlacement('duo/2v2', 12, daysAgo(40))] },
      legends: [{ name: 'MORDEX', count: 40 }],
    })

    const { outcome, calls } = await runRefresh(stub)
    const { row, stored } = await readStoredEsports(database, brawlhallaId)

    expect(outcome).toBe('succeeded')
    expect(calls.slice(0, 6)).toEqual(['player', 'pr 1', 'pr 2', 'placements 1', 'placements 2', 'legends'])
    expect(row).toMatchObject({ link: 'linked', brawltoolsPlayerId: 77, brawltoolsName: 'Ember', failureCount: 0 })
    expect(row?.eventLegends).toEqual([{ name: 'MORDEX', count: 40 }])
    expect(stored.pr1v1).toEqual(pr1v1)
    expect(stored.pr2v2).toEqual(pr2v2)

    expect(stored.placements.map(({ mode, tournamentId, placement }) => [mode, tournamentId, placement])).toEqual([
      [1, 'solo/1v1', 3],
      [2, 'duo/2v2', 12],
    ])
  })

  test('refresh fetches sets for the highlight events of All, 1v1 and 2v2, at most 12 deduplicated', async () => {
    // a 1v1 run of six top-8 finishes, newest best, and the same in 2v2 a year earlier
    const solo = [1, 2, 3, 4, 5, 6].map((place) => rawPlacement(`solo-${place}`, place, daysAgo(10 + place)))
    const duo = [1, 2, 3, 4, 5, 6].map((place) => rawPlacement(`duo-${place}`, place, daysAgo(400 + place)))
    const outsideTop8 = rawPlacement('solo-outside', 9, daysAgo(2))
    const crewBattle = rawPlacement('solo-crew', 1, daysAgo(3), 'Winter Crew Battle')

    const stub = answers({
      player,
      placements: { 1: [...solo, outsideTop8, crewBattle], 2: duo },
      matches: new Map([['solo-1', [match({ matchId: 'won' })]]]),
    })

    const { calls } = await runRefresh(stub)
    const { stored } = await readStoredEsports(database, brawlhallaId)

    const fetchedEvents = calls.filter((call) => call.startsWith('matches ')).map((call) => call.slice(8))

    // all and 1v1 take solo-1 to solo-4 from the last year; 2v2 has nothing that recent, so it takes duo-1 to duo-4
    expect(fetchedEvents.toSorted()).toEqual(
      ['duo-1', 'duo-2', 'duo-3', 'duo-4', 'solo-1', 'solo-2', 'solo-3', 'solo-4'].toSorted(),
    )

    expect(fetchedEvents.length).toBeLessThanOrEqual(12)
    expect(stored.setsByTournament.get('solo-1')?.map((set) => set.matchId)).toEqual(['won'])
    expect(stored.setsByTournament.get('duo-4')).toEqual([])
    expect(stored.setsByTournament.has('solo-5')).toBe(false)
  })

  test('refresh does not fetch the final sets of a highlight event again', async () => {
    await saveRefresh(database, {
      brawlhallaId,
      link: 'linked',
      player,
      pr1v1: null,
      pr2v2: null,
      placements: [placement({ tournamentId: 'old-final', startTime: daysAgo(60), placement: 1 })],
      eventLegends: [],
      checkedAt: daysAgo(8),
    })

    await saveEventSets(database, brawlhallaId, 'old-final', [match({ matchId: 'kept' })], daysAgo(50))

    const stub = answers({
      player,
      placements: { 1: [rawPlacement('old-final', 1, daysAgo(60)), rawPlacement('new', 2, daysAgo(1))], 2: [] },
    })

    const { calls } = await runRefresh(stub)
    const { stored } = await readStoredEsports(database, brawlhallaId)

    expect(calls.filter((call) => call.startsWith('matches '))).toEqual(['matches new'])
    expect(stored.setsByTournament.get('old-final')?.map((set) => set.matchId)).toEqual(['kept'])
  })

  test('refresh asks for a backfill after saving', async () => {
    const backfillsSeen: string[] = []
    const calls: string[] = []
    const { sourceAdmission } = createSourceAdmission()

    const job = createEsportsRefreshJob({
      database,
      logger: silentLogger,
      createClient: stubClient(
        answers({ player, placements: { 1: [rawPlacement('solo', 2, daysAgo(5))], 2: [] } }),
        calls,
      ),
      enqueueBackfill: async (id) => {
        const { row, stored } = await readStoredEsports(database, id)

        backfillsSeen.push(`${id} ${row?.link} ${stored.placements.length} placements`)
      },
    })

    await enqueue(database, esportsRefreshContract, brawlhallaId)
    await runJobOnce(createQueue(database, job), job, { sourceAdmission })

    expect(backfillsSeen).toEqual([`${brawlhallaId} linked 1 placements`])
  })

  test('refresh queues one backfill', async () => {
    const { sourceAdmission } = createSourceAdmission()

    const job = createEsportsRefreshJob({
      database,
      logger: silentLogger,
      createClient: stubClient(linkedStub(), []),
      enqueueBackfill: (id) => enqueueEsportsSetsBackfill(database, id),
    })

    // the second refresh finds the first one's backfill still pending
    for (let run = 0; run < 2; run += 1) {
      await enqueue(database, esportsRefreshContract, brawlhallaId)

      expect(await runJobOnce(createQueue(database, job), job, { sourceAdmission })).toBe('succeeded')
    }

    expect(await readBackfills()).toEqual([
      {
        status: 'pending',
        dedupeKey: `esports-sets-backfill:${brawlhallaId}`,
        resourceKey: `esports-sets-backfill:${brawlhallaId}`,
        workClass: 'maintenance',
      },
    ])
  })

  test('a 429 while fetching highlight sets asks for no backfill', async () => {
    const rateLimited = new BrawltoolsRateLimitError('/player/match', 30)
    const stub = linkedStub()

    stub.failures.set('matches solo', rateLimited)

    const { outcome, backfills } = await runRefresh(stub)

    // the refresh runs again once the pause is over, and asks then
    expect(outcome).toBe('retry')
    expect(backfills).toEqual([])
  })

  test('a lease lost while fetching highlight sets asks for no backfill', async () => {
    const backfills: number[] = []
    const calls: string[] = []
    const leaseLost = new AbortController()
    const createClient = stubClient(linkedStub(), calls)

    // the lease is lost once the refresh is saved, while the highlight event is being fetched
    const job = createEsportsRefreshJob({
      database,
      logger: silentLogger,
      createClient: (admit) =>
        createClient(async () => {
          await admit()

          if (calls.includes('legends')) {
            leaseLost.abort()
          }
        }),
      enqueueBackfill: async (id) => {
        backfills.push(id)
      },
    })

    const tools = {
      signal: leaseLost.signal,
      createSourceAdmitter: () => async () => {},
      queue: { complete: async () => 'lease-lost' },
    }

    const lease = { payload: { brawlhallaId } }

    expect(await job.run(lease as never, tools as never)).toBe('lease_lost')
    expect(calls).toContain('matches solo')
    expect(backfills).toEqual([])
  })

  test('a backfill that cannot be queued is logged, and the refresh keeps its own failure', async () => {
    const logger = { error: mock(() => undefined) }
    const { sourceAdmission } = createSourceAdmission()
    const stub = linkedStub()
    const queueDown = new Error('queue is down')

    stub.failures.set('matches solo', new Error('brawltools sent invalid json: /player/match'))

    const job = createEsportsRefreshJob({
      database,
      logger,
      createClient: stubClient(stub, []),
      enqueueBackfill: async () => {
        throw queueDown
      },
    })

    await enqueue(database, esportsRefreshContract, brawlhallaId)

    expect(await runJobOnce(createQueue(database, job), job, { sourceAdmission })).toBe('retry')
    expect(await readLastError('esports-refresh')).toBe('brawltools sent invalid json: /player/match')
    expect(logger.error).toHaveBeenCalledWith('esports.backfill.enqueue_failed', queueDown, { brawlhallaId })
  })

  test('a backfill that cannot be queued after a good refresh is logged, and the refresh succeeds', async () => {
    const logger = { error: mock(() => undefined) }
    const { sourceAdmission } = createSourceAdmission()

    const job = createEsportsRefreshJob({
      database,
      logger,
      createClient: stubClient(linkedStub(), []),
      enqueueBackfill: async () => {
        throw new Error('queue is down')
      },
    })

    await enqueue(database, esportsRefreshContract, brawlhallaId)

    expect(await runJobOnce(createQueue(database, job), job, { sourceAdmission })).toBe('succeeded')
    expect(logger.error).toHaveBeenCalledTimes(1)
  })

  test('a 503 records a failure and keeps the stored data', async () => {
    await saveRefresh(database, {
      brawlhallaId,
      link: 'linked',
      player,
      pr1v1: null,
      pr2v2: null,
      placements: [placement({ tournamentId: 'kept/1v1' })],
      eventLegends: [],
      checkedAt: daysAgo(8),
    })

    const unavailable = new BrawltoolsHttpError('brawltools answered 503 for /player/pr', 503, '/player/pr')
    const stub = answers({ player, failures: new Map([['pr 1', unavailable]]) })

    const { outcome, backfills } = await runRefresh(stub)
    const { row, stored } = await readStoredEsports(database, brawlhallaId)

    expect(outcome).toBe('succeeded')
    expect((await readOperation(database, 'esports-refresh')).status).toBe('succeeded')
    expect(row).toMatchObject({ link: 'linked', failureCount: 1 })
    expect(stored.placements.map((stored) => stored.tournamentId)).toEqual(['kept/1v1'])
    expect(backfills).toEqual([])
  })

  test('a 500 records a failure like a 503', async () => {
    const serverError = new BrawltoolsHttpError('brawltools answered 500 for /player/pr', 500, '/player/pr')
    const { outcome } = await runRefresh(answers({ player, failures: new Map([['pr 2', serverError]]) }))

    const { row } = await readStoredEsports(database, brawlhallaId)

    expect(outcome).toBe('succeeded')
    expect((await readOperation(database, 'esports-refresh')).status).toBe('succeeded')
    expect(row?.failureCount).toBe(1)
  })

  test('a 503 while fetching highlight sets keeps the saved profile, records a failure and asks for a backfill', async () => {
    const unavailable = new BrawltoolsHttpError('brawltools answered 503 for /player/match', 503, '/player/match')

    const stub = answers({
      player,
      placements: { 1: [rawPlacement('solo', 1, daysAgo(3))], 2: [] },
      failures: new Map([['matches solo', unavailable]]),
    })

    const { outcome, backfills } = await runRefresh(stub)
    const { row, stored } = await readStoredEsports(database, brawlhallaId)

    expect(outcome).toBe('succeeded')
    expect(stored.placements.map((saved) => saved.tournamentId)).toEqual(['solo'])
    expect(row).toMatchObject({ link: 'linked', failureCount: 1 })
    expect(row?.checkedAt.getTime()).toBeGreaterThan(row?.lastSuccessAt?.getTime() ?? Number.POSITIVE_INFINITY)
    // the backfill goes on to the other events, so one broken event can't hold back the rest
    expect(backfills).toEqual([brawlhallaId])
  })

  test('a highlight event brawltools rejects is skipped, and the refresh still succeeds', async () => {
    const logger = { error: mock(() => undefined) }
    const rejected = new BrawltoolsHttpError('brawltools answered 400 for /player/match', 400, '/player/match')

    const stub = answers({
      player,
      placements: { 1: [rawPlacement('broken', 1, daysAgo(3)), rawPlacement('fine', 2, daysAgo(4))], 2: [] },
      matches: new Map([['fine', [match({ matchId: 'won' })]]]),
      failures: new Map([['matches broken', rejected]]),
    })

    const { outcome, backfills } = await runRefresh(stub, logger)
    const { row, stored } = await readStoredEsports(database, brawlhallaId)

    // asking again would get the same 400, so the event waits for the backfill instead of failing the refresh
    expect(outcome).toBe('succeeded')
    expect((await readOperation(database, 'esports-refresh')).status).toBe('succeeded')
    expect(row).toMatchObject({ link: 'linked', failureCount: 0 })
    expect(stored.setsByTournament.get('fine')?.map((set) => set.matchId)).toEqual(['won'])
    expect(stored.setsByTournament.has('broken')).toBe(false)
    expect(backfills).toEqual([brawlhallaId])

    expect(logger.error).toHaveBeenCalledWith('esports.event_sets.rejected', rejected, {
      brawlhallaId,
      tournamentId: 'broken',
    })
  })

  test('a timeout records a failure like a 503', async () => {
    const timeout = new BrawltoolsNetworkError(
      'brawltools request timed out after 10000 ms: /player/bhId/:id',
      '/player/bhId/:id',
    )

    const { outcome } = await runRefresh(answers({ failures: new Map([['player', timeout]]) }))

    const { row } = await readStoredEsports(database, brawlhallaId)

    expect(outcome).toBe('succeeded')
    expect(row?.failureCount).toBe(1)
  })

  test('a malformed brawltools body records a failure', async () => {
    const malformed = new Error('brawltools sent invalid json: /player/placement/:id')
    const { outcome } = await runRefresh(answers({ player, failures: new Map([['placements 1', malformed]]) }))

    const operation = await readOperation(database, 'esports-refresh')
    const { row } = await readStoredEsports(database, brawlhallaId)

    // the job still fails, so the error reaches the dead letters, but the read now backs off a day
    expect(outcome).toBe('retry')
    expect(operation.errorCode).toBe('esports_refresh_failed')
    expect(row).toMatchObject({ link: 'none', failureCount: 1 })
  })

  test('an answer in the wrong shape goes to the dead letters at once and keeps the stored data', async () => {
    await saveRefresh(database, {
      brawlhallaId,
      link: 'linked',
      player,
      pr1v1: null,
      pr2v2: null,
      placements: [placement({ tournamentId: 'kept/1v1' })],
      eventLegends: [],
      checkedAt: daysAgo(8),
    })

    const wrongShape = new BrawltoolsResponseError('/player/pr', ['pr.region: Invalid input: expected string'])
    const { outcome, backfills } = await runRefresh(answers({ player, failures: new Map([['pr 1', wrongShape]]) }))

    const operation = await readOperation(database, 'esports-refresh')
    const { row, stored } = await readStoredEsports(database, brawlhallaId)

    // a retry would get the same answer, so the attempts are not spent on it
    expect(outcome).toBe('dead_letter')
    expect(operation).toMatchObject({ status: 'dead_letter', attemptCount: 1, errorCode: 'source_contract_invalid' })
    expect(await readLastError('esports-refresh')).toContain('/player/pr with an unexpected shape: pr.region')
    expect(row).toMatchObject({ link: 'linked', failureCount: 1 })
    expect(stored.placements.map((stored) => stored.tournamentId)).toEqual(['kept/1v1'])
    expect(backfills).toEqual([])
  })

  test('a highlight event answered in the wrong shape is skipped, and the refresh still succeeds', async () => {
    const logger = { error: mock(() => undefined) }
    const wrongShape = new BrawltoolsResponseError('/player/match', ['playerMatches[0].scores: Invalid input'])

    const stub = answers({
      player,
      placements: { 1: [rawPlacement('odd', 1, daysAgo(3)), rawPlacement('fine', 2, daysAgo(4))], 2: [] },
      matches: new Map([['fine', [match({ matchId: 'won' })]]]),
      failures: new Map([['matches odd', wrongShape]]),
    })

    const { outcome, backfills } = await runRefresh(stub, logger)
    const { row, stored } = await readStoredEsports(database, brawlhallaId)

    expect(outcome).toBe('succeeded')
    expect(row).toMatchObject({ link: 'linked', failureCount: 0 })
    expect(stored.setsByTournament.get('fine')?.map((set) => set.matchId)).toEqual(['won'])
    expect(stored.setsByTournament.has('odd')).toBe(false)
    expect(backfills).toEqual([brawlhallaId])

    expect(logger.error).toHaveBeenCalledWith('esports.event_sets.rejected', wrongShape, {
      brawlhallaId,
      tournamentId: 'odd',
    })
  })

  test('a spent brawltools budget defers without counting a failure', async () => {
    const budgetSpent = new SourceAdmissionLimitedError(20)
    const { outcome } = await runRefresh(answers({ player, failures: new Map([['pr 1', budgetSpent]]) }))

    const { row } = await readStoredEsports(database, brawlhallaId)

    expect(outcome).toBe('retry')
    expect((await readOperation(database, 'esports-refresh')).attemptCount).toBe(0)
    expect(row).toBeNull()
  })

  test('a 429 pauses the brawltools source and defers', async () => {
    const rateLimited = new BrawltoolsRateLimitError('/player/placement', 3_600)
    const stub = answers({ player, failures: new Map([['placements 1', rateLimited]]) })

    const { outcome, pauses } = await runRefresh(stub)
    const operation = await readOperation(database, 'esports-refresh')
    const { row } = await readStoredEsports(database, brawlhallaId)

    // the hour brawltools asked for is cut to the ten minute cap
    expect(outcome).toBe('retry')
    expect(pauses).toEqual([{ domain: 'brawltools', seconds: 600 }])
    expect(operation).toMatchObject({ status: 'pending', attemptCount: 0, errorCode: 'source_rate_limited' })
    expect(operation.waitSeconds).toBeGreaterThan(590)
    expect(operation.waitSeconds).toBeLessThanOrEqual(600)
    expect(row).toBeNull()
  })
})

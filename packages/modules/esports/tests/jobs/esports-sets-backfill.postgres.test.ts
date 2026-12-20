import { afterAll, beforeAll, beforeEach, describe, expect, mock, test } from 'bun:test'
import type { ModuleLogger } from '@brawltome/foundation'
import type { TestDatabase } from '@brawltome/foundation/testing'
import { createTestDatabase, silentLogger } from '@brawltome/foundation/testing'
import { playerModule } from '@brawltome/player'
import { queueModule } from '@brawltome/queue'
import { runJobOnce } from '@brawltome/queue/testing'
import { readStoredEsports } from '../../db/read-stored-esports'
import { saveEventSets } from '../../db/save-event-sets'
import type { RefreshInput } from '../../db/save-refresh'
import { saveRefresh } from '../../db/save-refresh'
import { esportsModule } from '../../index'
import { esportsSetsBackfillContract } from '../../jobs/esports-sets-backfill-contract'
import { createEsportsSetsBackfillJob } from '../../jobs/esports-sets-backfill-job'
import { BrawltoolsHttpError, BrawltoolsRateLimitError } from '../../source/brawltools-client'
import { match, placement } from '../domain/builders'
import type { BrawltoolsAnswers } from './job-harness'
import { answers, createQueue, createSourceAdmission, enqueue, readOperation, stubClient } from './job-harness'

const brawlhallaId = 4343
const player = { playerId: 88, name: 'Ash', brawlhallaId }
const dayMs = 24 * 60 * 60 * 1000

let database: TestDatabase

beforeAll(async () => {
  database = await createTestDatabase({
    label: 'esports_backfill',
    modules: [queueModule, playerModule, esportsModule],
  })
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

function linkedRefresh(overrides: Partial<RefreshInput> = {}): RefreshInput {
  return {
    brawlhallaId,
    link: 'linked',
    player,
    pr1v1: null,
    pr2v2: null,
    placements: [],
    eventLegends: [],
    checkedAt: daysAgo(1),
    ...overrides,
  }
}

async function runBackfill(stub: BrawltoolsAnswers, logger: ModuleLogger = silentLogger) {
  const calls: string[] = []
  const { sourceAdmission, admitted, pauses } = createSourceAdmission()
  const job = createEsportsSetsBackfillJob({ database, logger, createClient: stubClient(stub, calls) })

  await enqueue(database, esportsSetsBackfillContract, brawlhallaId)

  const outcome = await runJobOnce(createQueue(database, job), job, { sourceAdmission })

  return { outcome, calls, admitted, pauses }
}

describe('esports sets backfill job', () => {
  test('backfill fetches sets only for events listEventsMissingSets returns, one admitted call each', async () => {
    await saveRefresh(
      database,
      linkedRefresh({
        placements: [
          placement({ tournamentId: 'final-fetched', startTime: daysAgo(60) }),
          placement({ tournamentId: 'never-fetched', startTime: daysAgo(30) }),
          placement({ tournamentId: 'fetched-while-running', startTime: daysAgo(20) }),
        ],
      }),
    )

    await saveEventSets(database, brawlhallaId, 'final-fetched', [match({ matchId: 'kept' })], daysAgo(50))
    await saveEventSets(database, brawlhallaId, 'fetched-while-running', [], daysAgo(19))

    const stub = answers({
      matches: new Map([
        ['never-fetched', [match({ matchId: 'new' })]],
        ['fetched-while-running', [match({ matchId: 'complete' })]],
      ]),
    })

    const { outcome, calls, admitted } = await runBackfill(stub)
    const { stored } = await readStoredEsports(database, brawlhallaId)

    expect(outcome).toBe('succeeded')
    expect(calls.toSorted()).toEqual(['matches fetched-while-running', 'matches never-fetched'])
    expect(admitted).toEqual(['brawltools', 'brawltools'])
    expect(stored.setsByTournament.get('never-fetched')?.map((set) => set.matchId)).toEqual(['new'])
    expect(stored.setsByTournament.get('fetched-while-running')?.map((set) => set.matchId)).toEqual(['complete'])
    expect(stored.setsByTournament.get('final-fetched')?.map((set) => set.matchId)).toEqual(['kept'])
  })

  test('backfill makes no call for a player brawltools does not know', async () => {
    await saveRefresh(database, linkedRefresh({ link: 'none', player: null }))

    const { outcome, calls } = await runBackfill(answers())

    expect(outcome).toBe('succeeded')
    expect(calls).toEqual([])
  })

  test('a 503 during the backfill records a failure and keeps the sets already saved', async () => {
    await saveRefresh(
      database,
      linkedRefresh({
        placements: [
          placement({ tournamentId: 'a-first', startTime: daysAgo(30) }),
          placement({ tournamentId: 'b-down', startTime: daysAgo(40) }),
        ],
      }),
    )

    const unavailable = new BrawltoolsHttpError('brawltools answered 503 for /player/match', 503, '/player/match')

    const stub = answers({
      matches: new Map([['a-first', [match({ matchId: 'saved' })]]]),
      failures: new Map([['matches b-down', unavailable]]),
    })

    const { outcome } = await runBackfill(stub)
    const { row, stored } = await readStoredEsports(database, brawlhallaId)

    expect(outcome).toBe('succeeded')
    expect(row?.failureCount).toBe(1)
    expect(stored.setsByTournament.get('a-first')?.map((set) => set.matchId)).toEqual(['saved'])
  })

  test('an event that answers with an error is skipped, the rest are fetched, and one failure is recorded', async () => {
    await saveRefresh(
      database,
      linkedRefresh({
        placements: [
          placement({ tournamentId: 'a-broken', startTime: daysAgo(30) }),
          placement({ tournamentId: 'b-after', startTime: daysAgo(40) }),
          placement({ tournamentId: 'c-after', startTime: daysAgo(50) }),
        ],
      }),
    )

    const broken = new BrawltoolsHttpError('brawltools answered 500 for /player/match', 500, '/player/match')

    const stub = answers({
      matches: new Map([
        ['b-after', [match({ matchId: 'b' })]],
        ['c-after', [match({ matchId: 'c' })]],
      ]),
      failures: new Map([['matches a-broken', broken]]),
    })

    const { outcome, calls } = await runBackfill(stub)
    const { row, stored } = await readStoredEsports(database, brawlhallaId)

    expect(outcome).toBe('succeeded')
    expect(calls).toEqual(['matches a-broken', 'matches b-after', 'matches c-after'])
    expect(row?.failureCount).toBe(1)
    expect(stored.setsByTournament.has('a-broken')).toBe(false)
    expect(stored.setsByTournament.get('c-after')?.map((set) => set.matchId)).toEqual(['c'])
  })

  test('backfill stops once three events in a row fail, as brawltools is down then', async () => {
    const tournamentIds = ['a', 'b', 'c', 'd', 'e']

    await saveRefresh(
      database,
      linkedRefresh({ placements: tournamentIds.map((tournamentId) => placement({ tournamentId })) }),
    )

    const unavailable = new BrawltoolsHttpError('brawltools answered 503 for /player/match', 503, '/player/match')
    const failures = new Map(tournamentIds.map((tournamentId) => [`matches ${tournamentId}`, unavailable]))

    const { outcome, calls } = await runBackfill(answers({ failures }))
    const { row } = await readStoredEsports(database, brawlhallaId)

    expect(outcome).toBe('succeeded')
    expect(calls).toEqual(['matches a', 'matches b', 'matches c'])
    expect(row?.failureCount).toBe(1)
  })

  test('broken events at the start do not stop the rest, since brawltools answered for them', async () => {
    const broken = ['a', 'b', 'c']

    await saveRefresh(
      database,
      linkedRefresh({
        placements: [...broken, 'd'].map((tournamentId) => placement({ tournamentId })),
      }),
    )

    const malformed = new Error('brawltools sent invalid json: /player/match')
    const failures = new Map(broken.map((tournamentId) => [`matches ${tournamentId}`, malformed]))
    const stub = answers({ matches: new Map([['d', [match({ matchId: 'd' })]]]), failures })
    const logger = { error: mock(() => undefined) }
    const { calls } = await runBackfill(stub, logger)
    const { stored } = await readStoredEsports(database, brawlhallaId)

    expect(calls).toEqual(['matches a', 'matches b', 'matches c', 'matches d'])
    expect(stored.setsByTournament.get('d')?.map((set) => set.matchId)).toEqual(['d'])
    expect(logger.error).toHaveBeenCalledTimes(3)
  })

  test('a broken event is logged and skipped, without a recorded failure or a dead letter', async () => {
    await saveRefresh(
      database,
      linkedRefresh({
        placements: [
          placement({ tournamentId: 'a-broken', startTime: daysAgo(30) }),
          placement({ tournamentId: 'b-after', startTime: daysAgo(40) }),
        ],
      }),
    )

    const malformed = new Error('brawltools sent invalid json: /player/match')

    const stub = answers({
      matches: new Map([['b-after', [match({ matchId: 'b' })]]]),
      failures: new Map([['matches a-broken', malformed]]),
    })

    const logger = { error: mock(() => undefined) }
    const { outcome } = await runBackfill(stub, logger)
    const { row, stored } = await readStoredEsports(database, brawlhallaId)

    // the linked player keeps the 7 days, so one event that never fetches doesn't bring a refresh every day
    expect(outcome).toBe('succeeded')
    expect((await readOperation(database, 'esports-sets-backfill')).status).toBe('succeeded')
    expect(row?.failureCount).toBe(0)
    expect(stored.setsByTournament.get('b-after')?.map((set) => set.matchId)).toEqual(['b'])

    expect(logger.error).toHaveBeenCalledWith('esports.event_sets.failed', malformed, {
      brawlhallaId,
      tournamentId: 'a-broken',
    })
  })

  test('backfill leaves side mode events out', async () => {
    await saveRefresh(
      database,
      linkedRefresh({
        placements: [
          placement({ tournamentId: 'crew', tournamentName: 'Winter Crew Battle' }),
          placement({ tournamentId: 'solo', tournamentName: 'Frostbyte #19' }),
        ],
      }),
    )

    const { outcome, calls } = await runBackfill(answers())

    expect(outcome).toBe('succeeded')
    expect(calls).toEqual(['matches solo'])
  })

  test('backfill stops between events once the lease is lost', async () => {
    await saveRefresh(
      database,
      linkedRefresh({
        placements: [
          placement({ tournamentId: 'a-first', startTime: daysAgo(30) }),
          placement({ tournamentId: 'b-second', startTime: daysAgo(40) }),
        ],
      }),
    )

    const calls: string[] = []
    const leaseLost = new AbortController()
    const createClient = stubClient(answers(), calls)

    // the lease is lost while the first event is being fetched
    const job = createEsportsSetsBackfillJob({
      database,
      logger: silentLogger,
      createClient: (admit) =>
        createClient(async () => {
          await admit()
          leaseLost.abort()
        }),
    })

    const tools = {
      signal: leaseLost.signal,
      createSourceAdmitter: () => async () => {},
      queue: { complete: async () => 'lease-lost' },
    }

    const lease = { payload: { brawlhallaId } }

    expect(await job.run(lease as never, tools as never)).toBe('lease_lost')
    expect(calls).toEqual(['matches a-first'])
  })

  test('a 429 during the backfill pauses the brawltools source and defers', async () => {
    await saveRefresh(database, linkedRefresh({ placements: [placement({ tournamentId: 'slow' })] }))

    const rateLimited = new BrawltoolsRateLimitError('/player/match', 30)
    const { outcome, pauses } = await runBackfill(answers({ failures: new Map([['matches slow', rateLimited]]) }))

    expect(outcome).toBe('retry')
    expect(pauses).toEqual([{ domain: 'brawltools', seconds: 30 }])
    expect((await readOperation(database, 'esports-sets-backfill')).status).toBe('pending')
  })
})

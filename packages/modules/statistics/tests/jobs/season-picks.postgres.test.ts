import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'bun:test'
import type { TestDatabase } from '@brawltome/foundation/testing'
import { createTestDatabase } from '@brawltome/foundation/testing'
import type { SeasonPicks } from '@brawltome/player'
import { playerTestModules } from '@brawltome/player/testing'
import type { SourceAdmissionPort } from '@brawltome/queue'
import { createPostgresRefreshOperations } from '@brawltome/queue'
import { runJobOnce } from '@brawltome/queue/testing'
import { statisticsModule } from '../../index'
import {
  createSeasonPicksJob,
  readRetryDelaysMs,
  seasonPicksIntervalMs,
  seasonPicksPlayersPerRun,
} from '../../jobs/season-picks-job'
import { reconcileSeasonPicksSchedule } from '../../jobs/season-picks-schedule'
import { insertReset } from '../season-legend-fixtures'

const seasonStart = '2026-06-24T14:00:00.000Z'
const thisSeason = '2026-07-01T12:00:00.000Z'
const dayMs = 24 * 60 * 60 * 1000

type Legend = { legend_id: number; games: number; wins: number }
type Answer = Legend[] | 'missing' | 'broken' | 'rate-limited' | 'lease-lost' | 'failed-and-lease-lost'

type StoredPicksRow = {
  id: number
  region: string
  rating: number | null
  legends: Array<SeasonPicks['legends'][number] & { rating: number; peakRating: number }> | null
  observedAt: Date | null
  checkedAt: Date
}

class SourceRateLimitError extends Error {
  readonly retryAfterMs = 6_000
}

const sourceAdmission: SourceAdmissionPort = {
  admitSource: async () => ({ outcome: 'admitted' }),
  pauseSource: async () => {},
}

let database: TestDatabase
let runs = 0

function legend(legendId: number, games: number): Legend {
  return { legend_id: legendId, games, wins: Math.floor(games / 2) }
}

function profile(brawlhallaId: number, legends: Legend[]) {
  const games = legends.reduce((total, picked) => total + picked.games, 0)

  return {
    brawlhalla_id: brawlhallaId,
    name: 'Player',
    region: 'EU',
    region_ranks: [],
    rating: 2050,
    peak_rating: 2050,
    tier: 'Diamond',
    games,
    wins: 0,
    legends: legends.map((picked) => ({ ...picked, rating: 2050, peak_rating: 2050, tier: 'Diamond' })),
  }
}

async function insertStandings(
  ids: number[],
  { rating = 2000, games = 10, region = 'EU', observedAt = thisSeason } = {},
) {
  await database.sql`
    INSERT INTO players.leaderboard_ranked_observations
      (brawlhalla_id, region, rating, peak_rating, tier, wins, games, observed_at)
    SELECT brawlhalla_id, ${region}, ${rating}, ${rating}, NULL, 0, ${games}, ${observedAt}
    FROM unnest(${ids}::int[]) AS brawlhalla_id
  `
}

function idRange(firstId: number, count: number): number[] {
  return Array.from({ length: count }, (_, index) => firstId + index)
}

// another worker claims the run, and this one has had time to notice
async function takeLeaseOver() {
  await database.sql`
    UPDATE queue.operations SET lease_owner = 'replacement-worker', lease_token = lease_token + 1
    WHERE kind = 'season-picks' AND status = 'leased'
  `

  await Bun.sleep(200)
}

// runs the job once, the way the worker would, and answers who was read
async function collect(
  answerFor: (brawlhallaId: number) => Answer = () => [legend(3, 20)],
  at = thisSeason,
  admission = sourceAdmission,
  waitsTakeTime = false,
  v1Calls = 0,
) {
  const readIds: number[] = []
  const waitsMs: number[] = []
  const events: string[] = []

  const job = createSeasonPicksJob({
    database,
    createAdmittedSource: (admitSource) => ({
      getPlayerStatsV1Payload: async (brawlhallaId, mode, options) => {
        expect({ mode, options }).toEqual({ mode: 'ranked_1v1', options: { caller: 'background' } })
        await admitSource('brawlhalla-v1')
        readIds.push(brawlhallaId)

        const answer = answerFor(brawlhallaId)

        if (answer === 'rate-limited') {
          throw new SourceRateLimitError('slow down')
        }

        if (answer === 'lease-lost') {
          await takeLeaseOver()

          return profile(brawlhallaId, [legend(3, 20)])
        }

        if (answer === 'failed-and-lease-lost') {
          await takeLeaseOver()

          return null
        }

        if (answer === 'broken') {
          return { brawlhalla_id: brawlhallaId }
        }

        return answer === 'missing' ? null : profile(brawlhallaId, answer)
      },
    }),
    countV1Calls: async () => v1Calls,
    wait: async (delayMs) => void waitsMs.push(delayMs),
    now: () => {
      const waitedMs = waitsMs.reduce((total, waitMs) => total + waitMs, 0)

      return new Date(Date.parse(at) + (waitsTakeTime ? waitedMs : 0))
    },
    logger: { info: (event) => void events.push(event), error: (event) => void events.push(event) },
  })

  const queue = createPostgresRefreshOperations({ database }, { contracts: [], jobs: [job] })

  runs += 1

  await reconcileSeasonPicksSchedule(database, {
    scheduleKey: `test:season-picks:${runs}`,
    operationKeyPrefix: `test:season-picks:${runs}`,
    workClass: 'global-statistics',
    intervalMs: seasonPicksIntervalMs,
    firstDueAt: new Date(Date.now() - 60_000).toISOString(),
    payload: {},
    provenance: { source: 'integration-test' },
  })

  await queue.materializeDueSchedules()
  const outcome = await runJobOnce(queue, job, { sourceAdmission: admission, renewEveryMs: 20 })

  return { readIds, waitsMs, events, outcome }
}

async function storedPicks() {
  const rows = await database.sql<StoredPicksRow[]>`
    SELECT brawlhalla_id AS id, region, rating, legends, observed_at AS "observedAt", checked_at AS "checkedAt"
    FROM statistics.season_picks
    WHERE season_starts_at = ${seasonStart}
    ORDER BY brawlhalla_id
  `

  // toMatchObject takes any two dates for the same
  return rows.map((row) => ({
    ...row,
    observedAt: row.observedAt?.toISOString() ?? null,
    checkedAt: row.checkedAt.toISOString(),
  }))
}

function after(days: number): string {
  return new Date(Date.parse(thisSeason) + days * dayMs).toISOString()
}

beforeAll(async () => {
  database = await createTestDatabase({
    label: 'statistics_season_picks',
    modules: [...playerTestModules, statisticsModule],
  })
}, 30_000)

beforeEach(async () => {
  await database.sql`TRUNCATE players.leaderboard_ranked_observations, statistics.season_picks`
})

afterAll(async () => {
  await database?.drop()
}, 20_000)

describe('season picks job', () => {
  test('reads nobody before a season start is known', async () => {
    await insertStandings([1])

    expect((await collect()).readIds).toEqual([])

    await insertReset(database, { firstId: 100_000, day: '2026-03-25T15:00:00.000Z' })
    await insertReset(database, { firstId: 200_000, day: '2026-06-24T15:00:00.000Z' })
  })

  test('stores what a player picked this season', async () => {
    await insertStandings([1], { region: 'SEA' })
    await collect(() => [legend(3, 20), legend(4, 10), legend(5, 0)])

    expect(await storedPicks()).toEqual([
      {
        id: 1,
        region: 'SEA',
        rating: 2050,
        legends: [
          { legendId: 3, games: 20, wins: 10, rating: 2050, peakRating: 2050 },
          { legendId: 4, games: 10, wins: 5, rating: 2050, peakRating: 2050 },
        ],
        observedAt: thisSeason,
        checkedAt: thisSeason,
      },
    ])
  })

  test('reads diamond first, then the rest from 1800, and nobody else', async () => {
    await insertStandings([1, 2], { rating: 1800 })
    await insertStandings([3, 4], { rating: 2000 })
    await insertStandings([5], { rating: 1799 })
    await insertStandings([6], { games: 9 })
    await insertStandings([7], { observedAt: '2026-06-20T12:00:00.000Z' })

    const { readIds } = await collect()

    expect(new Set(readIds.slice(0, 2))).toEqual(new Set([3, 4]))
    expect(new Set(readIds.slice(2))).toEqual(new Set([1, 2]))
  })

  test('starts a season with any of the players, not with the oldest accounts', async () => {
    await insertStandings(idRange(1, 1000))

    const { readIds } = await collect()
    const averageId = readIds.reduce((total, id) => total + id, 0) / readIds.length

    expect(averageId).toBeGreaterThan(250)
    expect(averageId).toBeLessThan(750)
  })

  test('carries on with the rest in the next run', async () => {
    await insertStandings(idRange(1, seasonPicksPlayersPerRun + 5))

    const first = await collect()
    const second = await collect()
    const third = await collect()

    expect(first.readIds).toHaveLength(seasonPicksPlayersPerRun)
    expect(second.readIds).toHaveLength(5)
    expect(third.readIds).toEqual([])
    expect(new Set([...first.readIds, ...second.readIds]).size).toBe(seasonPicksPlayersPerRun + 5)
  })

  test('replaces an old read with a newer one of the same season', async () => {
    await insertStandings([1])
    await collect(() => [legend(3, 20)])

    expect((await collect(() => [legend(3, 25)], after(5))).readIds).toEqual([])

    await collect(() => [legend(3, 25)], after(6))

    expect(await storedPicks()).toMatchObject([{ legends: [{ legendId: 3, games: 25 }], observedAt: after(6) }])
  })

  test.each([
    ['fewer games', [legend(3, 12)]],
    ['more games, but fewer on a legend', [legend(3, 12), legend(4, 30)]],
    ['more games, all on another legend', [legend(4, 30)]],
  ])('keeps the finished season when a player starts over with %s', async (_name, legends) => {
    await insertStandings([1])
    await collect(() => [legend(3, 20)])
    await collect(() => legends, after(6))

    expect(await storedPicks()).toMatchObject([
      { legends: [{ legendId: 3, games: 20 }], observedAt: thisSeason, checkedAt: after(6) },
    ])
  })

  test('lets a player who fails wait a day, and stores them once a read works', async () => {
    await insertStandings([1, 2])

    const { events } = await collect((id) => (id === 1 ? 'missing' : [legend(3, 20)]))

    expect(events).toEqual(['statistics.season_picks.read_failed', 'statistics.season_picks.run'])
    expect(await storedPicks()).toMatchObject([{ id: 1, legends: null, observedAt: null }, { id: 2 }])
    expect((await collect()).readIds).toEqual([])
    expect((await collect(() => [legend(4, 30)], after(1))).readIds).toEqual([1])
    expect((await storedPicks())[0]).toMatchObject({ id: 1, legends: [{ legendId: 4, games: 30 }] })
  })

  test('keeps the picks of a player whose next read fails, and tries again a day later', async () => {
    await insertStandings([1])
    await collect(() => [legend(3, 20)])
    await collect(() => 'broken', after(6))

    expect(await storedPicks()).toMatchObject([
      { legends: [{ legendId: 3, games: 20 }], observedAt: thisSeason, checkedAt: after(6) },
    ])

    expect((await collect(undefined, after(7))).readIds).toEqual([1])
  })

  test('reads a player again an hour later when they have played, and not when they have not', async () => {
    await insertStandings([1, 2])
    await collect()

    await database.sql`
      UPDATE players.leaderboard_ranked_observations SET games = 11, observed_at = ${after(0.5 / 24)} WHERE brawlhalla_id = 1
    `

    expect((await collect(undefined, after(0.9 / 24))).readIds).toEqual([])
    expect((await collect(undefined, after(1 / 24))).readIds).toEqual([1])
    expect((await collect(undefined, after(2 / 24))).readIds).toEqual([])
  })

  test('reads a player again who has dropped below 1800', async () => {
    await insertStandings([1])
    await collect()
    await database.sql`UPDATE players.leaderboard_ranked_observations SET rating = 1500`

    expect((await collect(undefined, after(1))).readIds).toEqual([1])
  })

  test('reads a player again whose legend ratings were not kept', async () => {
    await insertStandings([1, 2])
    await collect((id) => (id === 1 ? [legend(3, 20)] : []))

    await database.sql`
      UPDATE statistics.season_picks SET legends = '[{"legendId": 3, "games": 20, "wins": 10}]' WHERE brawlhalla_id = 1
    `

    expect((await collect(undefined, after(1))).readIds).toEqual([1])
  })

  test('leaves V1 to the others while it is busy', async () => {
    await insertStandings([1])

    const busy = await collect(undefined, thisSeason, sourceAdmission, false, 1301)

    expect(busy).toMatchObject({ readIds: [], events: ['statistics.season_picks.skipped'], outcome: 'succeeded' })
    expect((await collect()).readIds).toEqual([1])
  })

  test('stops after three failures in a row, and the next run goes past them', async () => {
    await insertStandings(idRange(1, 10))

    const outage = await collect(() => 'broken')
    const recovered = await collect()

    expect(new Set(outage.readIds).size).toBe(3)
    expect(recovered.readIds).toHaveLength(7)
  })

  test('goes on when failures do not follow each other', async () => {
    await insertStandings(idRange(1, 10))

    const order: number[] = []

    const { readIds } = await collect((id) => {
      if (!order.includes(id)) {
        order.push(id)
      }

      return order.indexOf(id) % 3 === 2 ? [legend(3, 20)] : 'missing'
    })

    expect(new Set(readIds).size).toBe(10)
  })

  test('waits out a drop-out that hits everybody', async () => {
    await insertStandings([1, 2])

    let reads = 0

    const { readIds, waitsMs, events } = await collect(() => {
      reads += 1

      return reads <= readRetryDelaysMs.length ? 'missing' : [legend(3, 20)]
    })

    expect(readIds).toHaveLength(readRetryDelaysMs.length + 2)
    expect(new Set(readIds.slice(0, -1)).size).toBe(1)
    expect(waitsMs.slice(0, readRetryDelaysMs.length)).toEqual([...readRetryDelaysMs])
    expect(events).toEqual(['statistics.season_picks.run'])
    expect(await storedPicks()).toMatchObject([{ observedAt: thisSeason }, { observedAt: thisSeason }])
  })

  test('counts a player as failed after the last try', async () => {
    await insertStandings([1])

    const { readIds } = await collect(() => 'missing')

    expect(readIds).toHaveLength(readRetryDelaysMs.length + 1)
    expect(await storedPicks()).toMatchObject([{ id: 1, observedAt: null }])
  })

  test('ends a run that has waited for too long, and the next one goes on', async () => {
    await insertStandings(idRange(1, 20))

    const order: number[] = []

    // two in three fail, so it never looks like an outage
    const answerFor = (id: number) => {
      if (!order.includes(id)) {
        order.push(id)
      }

      return order.indexOf(id) % 3 === 2 ? [legend(3, 20)] : 'missing'
    }

    const flapping = await collect(answerFor, thisSeason, sourceAdmission, true)
    const next = await collect()

    // each failure takes 62 seconds, so the fourth one is past the four minutes
    expect(new Set(flapping.readIds).size).toBe(5)
    expect(next.readIds).toHaveLength(15)
  })

  test('tries the run again when admission fails between two tries', async () => {
    await insertStandings([1, 2])

    let admissions = 0

    const { outcome, readIds } = await collect(() => 'missing', thisSeason, {
      ...sourceAdmission,
      admitSource: async () => {
        admissions += 1

        if (admissions > 1) {
          throw new Error('lock timeout')
        }

        return { outcome: 'admitted' }
      },
    })

    expect(outcome).toBe('retry')
    expect(readIds).toHaveLength(1)
    expect(await storedPicks()).toEqual([])

    await database.sql`DELETE FROM queue.operations WHERE kind = 'season-picks' AND status <> 'succeeded'`
  })

  test('stops trying when a rate limit comes in between', async () => {
    await insertStandings([1, 2])

    let reads = 0

    const { readIds } = await collect(() => {
      reads += 1

      return reads === 1 ? 'missing' : 'rate-limited'
    })

    expect(readIds).toHaveLength(2)
    expect(await storedPicks()).toEqual([])
  })

  test('stops at a rate limit without holding it against the player', async () => {
    await insertStandings([1, 2])

    const limited = await collect(() => 'rate-limited')
    const next = await collect()

    expect(limited.readIds).toHaveLength(1)
    expect(await storedPicks()).toHaveLength(2)
    expect(next.readIds).toHaveLength(2)
  })

  test('stops when our own limit is reached, without holding it against the player', async () => {
    await insertStandings([1, 2])

    const { outcome } = await collect(undefined, thisSeason, {
      ...sourceAdmission,
      admitSource: async () => ({ outcome: 'rate-limited', retryAfterSeconds: 60 }),
    })

    expect(outcome).toBe('succeeded')
    expect(await storedPicks()).toEqual([])
  })

  test('tries the run again when admission fails, without holding it against the player', async () => {
    await insertStandings([1, 2])

    const { outcome, readIds } = await collect(undefined, thisSeason, {
      ...sourceAdmission,
      admitSource: async () => {
        throw new Error('lock timeout')
      },
    })

    expect({ outcome, readIds }).toEqual({ outcome: 'retry', readIds: [] })
    expect(await storedPicks()).toEqual([])

    await database.sql`DELETE FROM queue.operations WHERE kind = 'season-picks' AND status <> 'succeeded'`
  })

  test.each(['lease-lost', 'failed-and-lease-lost'] as const)(
    'stops when another worker takes over, after a read that is %s',
    async (answer) => {
      await insertStandings(idRange(1, 10))

      const { readIds, outcome } = await collect(() => answer)

      expect(readIds).toHaveLength(1)
      expect(outcome).toBe('lease_lost')
      expect(await storedPicks()).toEqual([])
    },
  )
})

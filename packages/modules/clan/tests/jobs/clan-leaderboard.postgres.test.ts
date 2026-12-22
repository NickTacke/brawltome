import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'bun:test'
import type { TestDatabase } from '@brawltome/foundation/testing'
import { createTestDatabase } from '@brawltome/foundation/testing'
import type { JobDefinition, SourceAdmissionPort } from '@brawltome/queue'
import { createPostgresRefreshOperations, queueModule } from '@brawltome/queue'
import { runJobOnce } from '@brawltome/queue/testing'
import { createPostgresClans } from '../../db/postgres-clans'
import { saveLeaderboard } from '../../db/save-leaderboard'
import { clanModule } from '../../index'
import type { ClanLeaderboardPayload } from '../../jobs/clan-leaderboard-contracts'
import { clanLeaderboardPages, createClanLeaderboardJob } from '../../jobs/clan-leaderboard-job'
import { clanLeaderboardRefreshGuilds, createClanLeaderboardRefreshJob } from '../../jobs/clan-leaderboard-refresh-job'
import {
  reconcileClanLeaderboardRefreshSchedule,
  reconcileClanLeaderboardSchedule,
} from '../../jobs/clan-leaderboard-schedules'

const noon = '2026-12-22T12:00:00.000Z'
const hourMs = 60 * 60 * 1000

class SourceRateLimitError extends Error {
  readonly retryAfterMs = 6_000
}

const sourceAdmission: SourceAdmissionPort = {
  admitSource: async () => ({ outcome: 'admitted' }),
  pauseSource: async () => {},
}

let database: TestDatabase
let runs = 0

function hoursAfterNoon(hours: number): string {
  return new Date(Date.parse(noon) + hours * hourMs).toISOString()
}

async function runScheduled(
  job: JobDefinition<ClanLeaderboardPayload>,
  reconcile: typeof reconcileClanLeaderboardSchedule,
) {
  const queue = createPostgresRefreshOperations({ database }, { contracts: [], jobs: [job] })

  runs += 1

  await reconcile(database, {
    scheduleKey: `test:${job.kind}:${runs}`,
    operationKeyPrefix: `test:${job.kind}:${runs}`,
    workClass: 'maintenance',
    intervalMs: hourMs,
    firstDueAt: new Date(Date.now() - 60_000).toISOString(),
    payload: {},
    provenance: { source: 'integration-test' },
  })

  await queue.materializeDueSchedules()

  return runJobOnce(queue, job, { sourceAdmission, renewEveryMs: 20 })
}

// another worker claims the run, and this one has had time to notice
async function takeLeaseOver() {
  await database.sql`
    UPDATE queue.operations SET lease_owner = 'replacement-worker', lease_token = lease_token + 1
    WHERE status = 'leased'
  `

  await Bun.sleep(200)
}

type PageAnswer = (page: number, call: number) => unknown

function guildOnPage(page: number) {
  return { guilds: [{ guild_id: 1_000 + page, rank: page }] }
}

async function collect(answer: PageAnswer = guildOnPage, at = noon) {
  const pages: number[] = []
  const waits: number[] = []
  const events: string[] = []

  const job = createClanLeaderboardJob({
    database,
    createAdmittedSource: (admitSource) => ({
      getGuildLeaderboardV1: async (page) => {
        await admitSource('brawlhalla-v1')
        pages.push(page)

        return answer(page, pages.length)
      },
    }),
    wait: async (delayMs) => void waits.push(delayMs),
    now: () => new Date(at),
    logger: { info: (event) => void events.push(event), error: (event) => void events.push(event) },
  })

  const outcome = await runScheduled(job, reconcileClanLeaderboardSchedule)

  return { outcome, pages, waits, events }
}

async function readRanks(collectedOn: string) {
  const rows = await database.sql<Array<{ clanId: number; rank: number }>>`
    SELECT clan_id AS "clanId", rank FROM clans.leaderboard_ranks WHERE collected_on = ${collectedOn} ORDER BY rank
  `

  return [...rows]
}

function guildStats(clanId: number) {
  return {
    guild_id: clanId,
    name: `Guild ${clanId}`,
    create_date: 1660000000,
    xp: '10',
    legacy_xp: '5',
    notice: '',
    tags: [],
    discord_invite_code: '',
    guild_points: '7',
    is_recruiting: false,
  }
}

function guildMembers(clanId: number) {
  return { guild_id: clanId, guild_members: [{ brawlhalla_id: clanId * 10, name: 'Member', xp: '1' }] }
}

type RefreshAnswer = 'found' | 'missing' | 'rate-limited' | 'lease-lost'

async function refresh(answerFor: (clanId: number) => RefreshAnswer = () => 'found', at = noon) {
  const calls: string[] = []

  const answer = async (section: string, clanId: number, payload: unknown) => {
    calls.push(`${section} ${clanId}`)

    const kind = answerFor(clanId)

    if (kind === 'rate-limited') {
      throw new SourceRateLimitError('slow down')
    }

    if (kind === 'lease-lost') {
      await takeLeaseOver()
    }

    return kind === 'missing' ? null : payload
  }

  const job = createClanLeaderboardRefreshJob({
    database,
    clans: createPostgresClans(database),
    createAdmittedSource: () => ({
      getGuildStatsV1: (clanId, options) => {
        expect(options).toEqual({ caller: 'background' })

        return answer('profile', clanId, guildStats(clanId))
      },
      getGuildMembersV1: (clanId) => answer('roster', clanId, guildMembers(clanId)),
    }),
    wait: async () => {},
    now: () => new Date(at),
    logger: { info: () => {} },
  })

  const outcome = await runScheduled(job, reconcileClanLeaderboardRefreshSchedule)

  return { outcome, calls }
}

function saveGuilds(clanIds: number[], collectedOn = '2026-12-22') {
  const entries = clanIds.map((clanId, index) => ({ clanId, rank: index + 1 }))

  return saveLeaderboard(database, { collectedOn, entries })
}

beforeAll(async () => {
  database = await createTestDatabase({ label: 'clan_leaderboard', modules: [queueModule, clanModule] })
}, 20_000)

afterAll(async () => {
  await database?.drop()
}, 20_000)

beforeEach(async () => {
  await database.sql`TRUNCATE clans.clans CASCADE`
  await database.sql`UPDATE queue.schedules SET enabled = false`
}, 20_000)

describe('clan leaderboard job', () => {
  test('saves the rank of every guild on the board, also of guilds never seen before', async () => {
    const { outcome, pages, events } = await collect()
    const ranks = await readRanks('2026-12-22')

    expect(outcome).toBe('succeeded')
    expect(pages).toHaveLength(clanLeaderboardPages)
    expect(ranks).toHaveLength(clanLeaderboardPages)
    expect(ranks[0]).toEqual({ clanId: 1_001, rank: 1 })
    expect(events).toEqual(['clan.leaderboard.collected'])
  })

  test('replaces the board of the same day and keeps the one of the day before', async () => {
    await saveGuilds([5, 6], '2026-12-21')
    await saveGuilds([5, 6], '2026-12-22')
    await collect()

    expect(await readRanks('2026-12-21')).toEqual([
      { clanId: 5, rank: 1 },
      { clanId: 6, rank: 2 },
    ])

    expect(await readRanks('2026-12-22')).toHaveLength(clanLeaderboardPages)
  })

  test('counts a guild that moved to a later page while reading only once', async () => {
    await collect((page) => (page === 2 ? { guilds: [{ guild_id: 1_001, rank: 2 }] } : guildOnPage(page)))

    const ranks = await readRanks('2026-12-22')

    expect(ranks).toHaveLength(clanLeaderboardPages - 1)
    expect(ranks[0]).toEqual({ clanId: 1_001, rank: 2 })
  })

  test('waits out a page that drops out for a moment', async () => {
    const { pages, waits } = await collect((page, call) => (call === 3 || call === 4 ? null : guildOnPage(page)))

    expect(pages.slice(0, 6)).toEqual([1, 2, 3, 3, 3, 4])
    expect(waits.filter((delayMs) => delayMs >= 2_000)).toEqual([2_000, 10_000])
    expect(await readRanks('2026-12-22')).toHaveLength(clanLeaderboardPages)
  })

  test('keeps the last board when a page stays down, and leaves the rest to the next run', async () => {
    await saveGuilds([5])

    const { outcome, pages, events } = await collect((page) => (page === 3 ? null : guildOnPage(page)))

    expect(outcome).toBe('succeeded')
    expect(pages).toEqual([1, 2, 3, 3, 3, 3])
    expect(events).toEqual(['clan.leaderboard.failed'])
    expect(await readRanks('2026-12-22')).toEqual([{ clanId: 5, rank: 1 }])
  })

  test('stops at once when it is rate limited', async () => {
    const { outcome, pages } = await collect((page) => {
      if (page === 2) {
        throw new SourceRateLimitError('slow down')
      }

      return guildOnPage(page)
    })

    expect(outcome).toBe('succeeded')
    expect(pages).toEqual([1, 2])
    expect(await readRanks('2026-12-22')).toEqual([])
  })

  test('saves nothing once another worker has taken the run over', async () => {
    const { outcome, pages } = await collect(async (page) => {
      if (page === 2) {
        await takeLeaseOver()
      }

      return guildOnPage(page)
    })

    expect(outcome).toBe('lease_lost')
    expect(pages).toEqual([1, 2])
    expect(await readRanks('2026-12-22')).toEqual([])
  })
})

describe('clan leaderboard refresh job', () => {
  test('fetches the profile and roster of guilds that have neither, best rank first', async () => {
    await saveGuilds([20, 10])

    const { outcome, calls } = await refresh()

    expect(outcome).toBe('succeeded')
    expect(calls).toEqual(['profile 20', 'roster 20', 'profile 10', 'roster 10'])

    const [stored] = await database.sql`
      SELECT clan_name AS name, brawlhalla_id AS member
      FROM clans.profiles JOIN clans.members USING (clan_id) WHERE clan_id = 20
    `

    expect(stored).toEqual({ name: 'Guild 20', member: 200 })
  })

  test('reads only the newest board', async () => {
    await saveGuilds([10], '2026-12-21')
    await saveGuilds([20], '2026-12-22')

    expect((await refresh()).calls).toEqual(['profile 20', 'roster 20'])
  })

  test('refreshes a profile after 12 hours and a roster after a day', async () => {
    await saveGuilds([10])
    await refresh()

    expect((await refresh(undefined, hoursAfterNoon(11))).calls).toEqual([])
    expect((await refresh(undefined, hoursAfterNoon(13))).calls).toEqual(['profile 10'])
    expect((await refresh(undefined, hoursAfterNoon(24.5))).calls).toEqual(['roster 10'])
  })

  test('lets a guild that failed rest for an hour and puts it behind the ones not checked yet', async () => {
    const waiting = Array.from({ length: clanLeaderboardRefreshGuilds }, (_, index) => 100 + index)

    await saveGuilds([10, ...waiting])
    await refresh((clanId) => (clanId === 10 ? 'missing' : 'found'))

    const soon = await refresh(undefined, hoursAfterNoon(0.5))
    const later = await refresh(undefined, hoursAfterNoon(2))

    expect(soon.calls).toEqual(['profile 124', 'roster 124'])
    expect(later.calls).toEqual(['profile 10', 'roster 10'])
  })

  test('takes V1 to be down after three failing guilds in a row', async () => {
    await saveGuilds([1, 2, 3, 4])

    const { outcome, calls } = await refresh(() => 'missing')

    expect(outcome).toBe('succeeded')
    expect(calls.filter((call) => call.startsWith('profile'))).toEqual(['profile 1', 'profile 2', 'profile 3'])
  })

  test('stops at a rate limit without failing the run', async () => {
    await saveGuilds([1, 2])

    const { outcome, calls } = await refresh(() => 'rate-limited')

    expect(outcome).toBe('succeeded')
    expect(calls).toEqual(['profile 1'])
  })

  test('stops once another worker has taken the run over', async () => {
    await saveGuilds([1, 2])

    const { outcome, calls } = await refresh((clanId) => (clanId === 1 ? 'lease-lost' : 'found'))

    expect(outcome).toBe('lease_lost')
    expect(calls).toEqual(['profile 1', 'roster 1'])
  })
})

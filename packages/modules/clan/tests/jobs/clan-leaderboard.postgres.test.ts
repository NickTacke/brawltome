import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'bun:test'
import type { TestDatabase } from '@brawltome/foundation/testing'
import { createTestDatabase } from '@brawltome/foundation/testing'
import type { JobDefinition, SourceAdmissionPort } from '@brawltome/queue'
import { createPostgresRefreshOperations } from '@brawltome/queue'
import { runJobOnce } from '@brawltome/queue/testing'
import { createPostgresClans } from '../../db/postgres-clans'
import { saveLeaderboard } from '../../db/save-leaderboard'
import type { MemberRating } from '../../domain/clan-ratings'
import type { ClanLeaderboardPayload } from '../../jobs/clan-leaderboard-contracts'
import { clanLeaderboardLimitMs, clanLeaderboardPages, createClanLeaderboardJob } from '../../jobs/clan-leaderboard-job'
import {
  allTimeLeaderboardGuilds,
  clanLeaderboardRefreshGuilds,
  clanLeaderboardRefreshLimitMs,
  createClanLeaderboardRefreshJob,
  sharedErrorMs,
} from '../../jobs/clan-leaderboard-refresh-job'
import {
  reconcileClanLeaderboardRefreshSchedule,
  reconcileClanLeaderboardSchedule,
} from '../../jobs/clan-leaderboard-schedules'
import { clansRatedPerRun } from '../../jobs/rate-clans'
import { clanTestModules } from '../test-modules'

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
  admission = sourceAdmission,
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

  return runJobOnce(queue, job, { sourceAdmission: admission, renewEveryMs: 20 })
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

async function collect(
  answer: PageAnswer = guildOnPage,
  { pageMs = 0, admission = sourceAdmission, startsAt = noon } = {},
) {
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
    now: () => new Date(Date.parse(startsAt) + pages.length * pageMs),
    logger: { info: (event) => void events.push(event), error: (event) => void events.push(event) },
  })

  const outcome = await runScheduled(job, reconcileClanLeaderboardSchedule, admission)

  return { outcome, pages, waits, events }
}

async function readRanks(collectedOn: string) {
  const rows = await database.sql<Array<{ clanId: number; rank: number }>>`
    SELECT clan_id AS "clanId", rank FROM clans.leaderboard_ranks WHERE collected_on = ${collectedOn} ORDER BY rank
  `

  return [...rows]
}

async function readPreviousRanks(collectedOn: string) {
  const rows = await database.sql<Array<{ previousRank: number | null }>>`
    SELECT previous_rank AS "previousRank" FROM clans.leaderboard_ranks WHERE collected_on = ${collectedOn} ORDER BY rank
  `

  return rows.map(({ previousRank }) => previousRank)
}

const boardClanIds = Array.from({ length: clanLeaderboardPages }, (_, index) => 1_001 + index)

// the ranks guilds have while the pages give them so many places higher
function ranksBelow(places: number): number[] {
  return boardClanIds.map((_clanId, index) => index + 1 + places)
}

function saveWeek(collectedOn: string, placesBelow: number) {
  const entries = boardClanIds.map((clanId, index) => ({ clanId, rank: index + 1 + placesBelow, previousRank: null }))

  return saveLeaderboard(database, { collectedOn, weekEnding: '2026-12-17', entries })
}

type StoredRatings = {
  clanId: number
  ratedAt: Date
  ratedMembers: number
  averageRating: number | null
  diamond: number
  topPlayerId: number | null
  topRating: number | null
  topLegend: string | null
}

async function readRatings() {
  const rows = await database.sql<StoredRatings[]>`
    SELECT clan_id AS "clanId", rated_at AS "ratedAt", rated_members AS "ratedMembers",
           average_rating AS "averageRating", diamond, top_player_id AS "topPlayerId", top_rating AS "topRating",
           top_legend AS "topLegend"
    FROM clans.ratings ORDER BY clan_id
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

async function refresh(
  answerFor: (clanId: number, section: string, nowMs: number) => RefreshAnswer | Promise<RefreshAnswer> = () => 'found',
  at = noon,
  memberRatings: MemberRating[] = [],
  callMs = 0,
  onWait: (delayMs: number) => unknown = () => {},
) {
  const calls: string[] = []
  const failures: unknown[] = []
  let waitedMs = 0
  let summary: unknown

  const now = () => new Date(Date.parse(at) + waitedMs + calls.length * callMs)

  const answer = async (section: string, clanId: number, payload: unknown) => {
    calls.push(`${section} ${clanId}`)

    const kind = await answerFor(clanId, section, now().getTime())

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
    wait: async (delayMs) => {
      await onWait(delayMs)
      waitedMs += delayMs
    },
    now,
    logger: {
      info: (_event, fields) => {
        summary = fields
      },
      error: (_event, error, fields) => void failures.push({ error: String(error), ...fields }),
    },
    readMemberRatings: async (playerIds) =>
      memberRatings.filter(({ brawlhallaId }) => playerIds.includes(brawlhallaId)),
  })

  const outcome = await runScheduled(job, reconcileClanLeaderboardRefreshSchedule)

  return { outcome, calls, failures, summary, waitedMs }
}

function saveGuilds(clanIds: number[], collectedOn = '2026-12-22') {
  const entries = clanIds.map((clanId, index) => ({ clanId, rank: index + 1, previousRank: null }))

  return saveLeaderboard(database, { collectedOn, weekEnding: '2026-12-17', entries })
}

beforeAll(async () => {
  database = await createTestDatabase({ label: 'clan_leaderboard', modules: clanTestModules })
}, 20_000)

afterAll(async () => {
  await database?.drop()
}, 20_000)

beforeEach(async () => {
  await database.sql`TRUNCATE clans.clans CASCADE`
  await database.sql`UPDATE queue.schedules SET enabled = false`

  // a run that lost its lease stays leased and would keep its slot
  await database.sql`
    UPDATE queue.operations SET status = 'succeeded', lease_owner = NULL, lease_expires_at = NULL, completed_at = now()
    WHERE status = 'leased'
  `
}, 20_000)

describe('clan leaderboard job', () => {
  test('saves the rank of every guild on the board, also of guilds never seen before', async () => {
    const { outcome, pages, events } = await collect()
    const ranks = await readRanks('2026-12-22')

    expect(outcome).toBe('succeeded')
    expect(pages).toHaveLength(clanLeaderboardPages + 1)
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

  test('saves the ranks of the week before, from the last board of that week', async () => {
    await saveWeek('2026-12-16', 2)
    await saveWeek('2026-12-17', 1)
    await saveWeek('2026-12-18', 0)
    await collect()
    expect(await readPreviousRanks('2026-12-22')).toEqual(ranksBelow(1))

    // a later board of the same day
    await collect()
    expect(await readPreviousRanks('2026-12-22')).toEqual(ranksBelow(1))
  })

  // on the last morning of a week, the last day of the one before is this far back
  test('looks eight days back for the week before', async () => {
    await saveWeek('2026-12-14', 1)
    await collect()

    expect(await readPreviousRanks('2026-12-22')).toEqual(ranksBelow(1))
  })

  // the game ranks a week on Wednesday morning, the day before it ends
  test.each([
    { ranks: 'old', placesBelow: 0, weekEnding: '2026-12-17' },
    { ranks: 'new', placesBelow: 1, weekEnding: '2026-12-24' },
  ])('files a Wednesday board with $ranks ranks under $weekEnding', async ({ placesBelow, weekEnding }) => {
    await saveWeek('2026-12-22', placesBelow)
    await collect(guildOnPage, { startsAt: '2026-12-23T12:00:00.000Z' })

    const weeks = await database.sql`
      SELECT DISTINCT week_ending::text AS "weekEnding" FROM clans.leaderboard_ranks WHERE collected_on = '2026-12-23'
    `

    expect([...weeks]).toEqual([{ weekEnding }])
  })

  test('has no previous ranks when the week before was not stored', async () => {
    await saveWeek('2026-12-13', 1)
    await collect()

    expect(await readPreviousRanks('2026-12-22')).toEqual(boardClanIds.map(() => null))
  })

  test.each([1, 20, 175, clanLeaderboardPages])(
    'leaves a board to the next run when the week turned over after %d calls',
    async (callsBefore) => {
      await saveWeek('2026-12-21', 1)

      // the ranks on a page stay the same, other guilds hold them
      const { outcome, events } = await collect((page, call) => ({
        guilds: [{ guild_id: (call <= callsBefore ? 5_000 : 1_000) + page, rank: page }],
      }))

      expect(outcome).toBe('succeeded')
      expect(events).toEqual(['clan.leaderboard.failed'])
      expect(await readRanks('2026-12-22')).toEqual([])

      expect((await collect()).events).toEqual(['clan.leaderboard.collected'])
      expect(await readPreviousRanks('2026-12-22')).toEqual(ranksBelow(1))
    },
  )

  test('counts a guild that moved to a later page while reading only once', async () => {
    await collect((page) => (page === 2 ? { guilds: [{ guild_id: 1_001, rank: 2 }] } : guildOnPage(page)))

    const ranks = await readRanks('2026-12-22')

    expect(ranks).toHaveLength(clanLeaderboardPages - 1)
    expect(ranks[0]).toEqual({ clanId: 1_001, rank: 2 })
  })

  test('waits out a page that drops out for a moment', async () => {
    const { pages, waits } = await collect((page, call) => (call === 3 || call === 4 ? null : guildOnPage(page)))

    expect(pages.slice(1, 6)).toEqual([1, 2, 2, 2, 3])
    expect(waits.filter((delayMs) => delayMs >= 2_000)).toEqual([2_000, 10_000])
    expect(await readRanks('2026-12-22')).toHaveLength(clanLeaderboardPages)
  })

  test('keeps the last board when a page stays down, and leaves the rest to the next run', async () => {
    await saveGuilds([5])

    const { outcome, pages, events } = await collect((page) => (page === 3 ? null : guildOnPage(page)))

    expect(outcome).toBe('succeeded')
    expect(pages.slice(1)).toEqual([1, 2, 3, 3, 3, 3])
    expect(events).toEqual(['clan.leaderboard.failed'])
    expect(await readRanks('2026-12-22')).toEqual([{ clanId: 5, rank: 1 }])
  })

  test('fails the run when there has been no board for a whole day, so the alert goes off', async () => {
    await saveGuilds([5], '2026-12-21')
    expect((await collect(() => null)).outcome).toBe('succeeded')

    await database.sql`UPDATE clans.leaderboard_ranks SET collected_on = '2026-12-20'`
    expect((await collect(() => null)).outcome).toBe('retry')
  })

  test('gives the slot back when V1 is too slow to finish', async () => {
    await saveGuilds([5])

    const { outcome, pages } = await collect(guildOnPage, { pageMs: clanLeaderboardLimitMs / 10 })

    expect(outcome).toBe('succeeded')
    expect(pages).toHaveLength(10)
    expect(await readRanks('2026-12-22')).toEqual([{ clanId: 5, rank: 1 }])
  })

  test('retries when admission fails, since that is not V1', async () => {
    await saveGuilds([5])

    const admitSource = async () => {
      throw new Error('admission database is down')
    }

    const { outcome, waits } = await collect(guildOnPage, { admission: { ...sourceAdmission, admitSource } })

    expect(outcome).toBe('retry')
    expect(waits).toEqual([])
  })

  test('retries when the board can not be saved', async () => {
    await saveGuilds([5])

    // larger than a Postgres integer
    const { outcome } = await collect((page) => ({ guilds: [{ guild_id: page, rank: 3_000_000_000 }] }))

    expect(outcome).toBe('retry')
    expect(await readRanks('2026-12-22')).toEqual([{ clanId: 5, rank: 1 }])
  })

  test('stops at once when it is rate limited', async () => {
    await saveGuilds([5])

    const { outcome, pages } = await collect((page) => {
      if (page === 2) {
        throw new SourceRateLimitError('slow down')
      }

      return guildOnPage(page)
    })

    expect(outcome).toBe('succeeded')
    expect(pages.slice(1)).toEqual([1, 2])
    expect(await readRanks('2026-12-22')).toEqual([{ clanId: 5, rank: 1 }])
  })

  test('saves nothing once another worker has taken the run over', async () => {
    const { outcome, pages } = await collect(async (page) => {
      if (page === 2) {
        await takeLeaseOver()
      }

      return guildOnPage(page)
    })

    expect(outcome).toBe('lease_lost')
    expect(pages.slice(1)).toEqual([1, 2])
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

  test('also takes the guilds with the most points or lifetime xp of all time', async () => {
    const quietGuilds = allTimeLeaderboardGuilds + 2

    // guild 1 leads by points and the last one by xp. guild 501 is just outside the top 500 of either
    await database.sql`INSERT INTO clans.clans (clan_id) SELECT generate_series(1, ${quietGuilds}::int)`

    await database.sql`
      INSERT INTO clans.profiles (clan_id, clan_name, clan_create_date, clan_xp, clan_lifetime_xp, guild_points)
      SELECT id, 'Guild', now(), 0, CASE WHEN id = ${quietGuilds}::int THEN 9999 ELSE 1000 - id END, 1000 - id
      FROM generate_series(1, ${quietGuilds}::int) id
    `

    await database.sql`
      INSERT INTO clans.profile_state (clan_id, checked_at, check_provenance, last_success_at, last_success_provenance)
      SELECT id, ${noon}::timestamptz, '{}', ${noon}::timestamptz, '{}'
      FROM generate_series(2, ${allTimeLeaderboardGuilds}::int) id
    `

    await database.sql`
      INSERT INTO clans.roster_state (clan_id, checked_at, check_provenance, last_success_at, last_success_provenance)
      SELECT clan_id, checked_at, check_provenance, last_success_at, last_success_provenance FROM clans.profile_state
    `

    // a guild without points isn't at the top of them
    await database.sql`INSERT INTO clans.clans (clan_id) VALUES (600)`

    await database.sql`
      INSERT INTO clans.profiles (clan_id, clan_name, clan_create_date, clan_xp, clan_lifetime_xp, guild_points)
      VALUES (600, 'Guild', now(), 0, 0, NULL)
    `

    await saveGuilds([700])

    const { calls } = await refresh()

    expect(calls.filter((call) => call.startsWith('profile'))).toEqual(['profile 700', 'profile 1', 'profile 502'])
  })

  test('refreshes a profile after 3 hours and a roster after a day', async () => {
    await saveGuilds([10])
    await refresh()

    expect((await refresh(undefined, hoursAfterNoon(2.5))).calls).toEqual([])
    expect((await refresh(undefined, hoursAfterNoon(3.5))).calls).toEqual(['profile 10'])
    expect((await refresh(undefined, hoursAfterNoon(23))).calls).toEqual(['profile 10'])
    expect((await refresh(undefined, hoursAfterNoon(24.5))).calls).toEqual(['roster 10'])
  })

  test('takes the profile of a guild outside the rankings once a day, after those on them', async () => {
    // noon is on a Tuesday, two days later the new guild week has started
    const lastRanked = allTimeLeaderboardGuilds
    const quiet = lastRanked + 1
    const gone = lastRanked + 2

    await database.sql`INSERT INTO clans.clans (clan_id) SELECT generate_series(1, ${gone}::int)`

    await database.sql`
      INSERT INTO clans.profiles (clan_id, clan_name, clan_create_date, clan_xp, clan_lifetime_xp, guild_points)
      SELECT id, 'Guild', now(), 0, 1000 - id, 1000 - id FROM generate_series(1, ${gone}::int) id
    `

    await database.sql`
      INSERT INTO clans.roster_state (clan_id, checked_at, check_provenance, last_success_at, last_success_provenance)
      SELECT id, ${hoursAfterNoon(74)}::timestamptz, '{}', ${hoursAfterNoon(74)}::timestamptz, '{}'
      FROM generate_series(1, ${lastRanked}::int) id
    `

    await database.sql`
      INSERT INTO clans.profile_state (clan_id, checked_at, check_provenance, last_success_at, last_success_provenance)
      SELECT clan_id, seen_at, '{}', seen_at, '{}'
      FROM clans.clans
      CROSS JOIN LATERAL (
        SELECT CASE clan_id
          WHEN ${lastRanked} THEN ${hoursAfterNoon(70)}::timestamptz
          WHEN ${quiet} THEN ${hoursAfterNoon(48)}::timestamptz
          WHEN ${gone} THEN ${hoursAfterNoon(-7 * 24)}::timestamptz
          ELSE ${hoursAfterNoon(74)}::timestamptz
        END AS seen_at
      ) AS state
    `

    expect((await refresh(undefined, hoursAfterNoon(71))).calls).toEqual([])

    expect((await refresh(() => 'missing', hoursAfterNoon(74.5))).calls).toEqual([
      `profile ${lastRanked}`,
      `profile ${lastRanked}`,
      `profile ${quiet}`,
      `profile ${quiet}`,
    ])

    // the quiet one rests for a day after a failure, the ranked one for an hour
    expect((await refresh(undefined, hoursAfterNoon(76))).calls).toEqual([`profile ${lastRanked}`])
  })

  test('leaves the time to the weekly count while points stand still', async () => {
    await saveGuilds([10])
    await refresh(undefined, hoursAfterNoon(20))

    // wednesday at 13:00 and 21:00 UTC
    expect((await refresh(undefined, hoursAfterNoon(25))).calls).toEqual([])
    expect((await refresh(undefined, hoursAfterNoon(33))).calls).toEqual(['profile 10'])
  })

  test('lets a guild that failed rest for an hour and puts it behind the ones not checked yet', async () => {
    await saveGuilds([10])
    await refresh()
    await refresh(() => 'missing', hoursAfterNoon(25))

    await saveGuilds([10, 20])
    expect((await refresh(undefined, hoursAfterNoon(25.5))).calls).toEqual(['profile 20', 'roster 20'])

    await saveGuilds([10, 20, 30])

    expect((await refresh(undefined, hoursAfterNoon(27))).calls).toEqual([
      'profile 30',
      'roster 30',
      'profile 10',
      'roster 10',
    ])
  })

  test('lets a new guild that never answered rest for four hours', async () => {
    await saveGuilds([10])
    await refresh(() => 'missing')

    expect((await refresh(undefined, hoursAfterNoon(3))).calls).toEqual([])
    expect((await refresh(undefined, hoursAfterNoon(5))).calls).toEqual(['profile 10', 'roster 10'])
  })

  test('lets a guild that has not answered for two days rest for a day', async () => {
    await saveGuilds([10])
    await refresh()
    await refresh(() => 'missing', hoursAfterNoon(49))

    expect((await refresh(undefined, hoursAfterNoon(72))).calls).toEqual([])
    expect((await refresh(undefined, hoursAfterNoon(74))).calls).toEqual(['profile 10', 'roster 10'])
  })

  test('lets a guild rest for a day when it has been known for two days and never answered', async () => {
    await saveGuilds([10])
    await database.sql`UPDATE clans.clans SET created_at = ${noon}`
    await refresh(() => 'missing', hoursAfterNoon(49))

    expect((await refresh(undefined, hoursAfterNoon(72))).calls).toEqual([])
    expect((await refresh(undefined, hoursAfterNoon(74))).calls).toEqual(['profile 10', 'roster 10'])
  })

  test('refreshes the guilds after a broken one, which get its error until V1 forgets it', async () => {
    await saveGuilds([1, 2, 3])

    let sharedUntilMs = 0

    const { calls, failures, waitedMs } = await refresh((clanId, section, nowMs) => {
      if (section === 'roster' || (clanId !== 1 && nowMs >= sharedUntilMs)) {
        return 'found'
      }

      // the cache keeps the first error, a call that gets it doesn't make it last longer
      if (nowMs >= sharedUntilMs) {
        sharedUntilMs = nowMs + 10_000
      }

      return 'missing'
    })

    expect(calls).toEqual(['profile 1', 'profile 1', 'roster 1', 'profile 2', 'roster 2', 'profile 3', 'roster 3'])
    expect(failures).toEqual([{ error: 'Error: ambiguous guild stats 404', clanId: 1, section: 'profile' }])

    // twice for the error, and the pauses after guilds 2 and 3. the one after guild 1 counts towards the second wait
    expect(waitedMs).toBe(2 * sharedErrorMs + 2 * 250)
  })

  test('asks a guild again that only failed once', async () => {
    await saveGuilds([1])

    let answers = 0

    const { calls, failures, summary } = await refresh(() => {
      answers += 1

      return answers === 1 ? 'missing' : 'found'
    })

    expect(calls).toEqual(['profile 1', 'profile 1', 'roster 1'])
    expect(failures).toEqual([])
    expect(summary).toMatchObject({ refreshed: 1, failed: 0 })
  })

  test('leaves the guilds past the limit to the next run', async () => {
    await saveGuilds(Array.from({ length: clanLeaderboardRefreshGuilds + 1 }, (_, index) => index + 1))

    // the run stops at its first call, fetching every guild would take seconds
    const { summary } = await refresh(() => 'rate-limited')

    expect(summary).toMatchObject({ due: clanLeaderboardRefreshGuilds })
  })

  test('takes the guilds longest unchecked first, by the section that is due', async () => {
    await saveGuilds([1, 2, 3])

    // guild 1 was checked last, and the fresh roster of guild 3 doesn't put its old profile behind
    await database.sql`
      INSERT INTO clans.profile_state (clan_id, checked_at, check_provenance, last_success_at, last_success_provenance)
      SELECT clan_id, checked_at::timestamptz, '{}', checked_at::timestamptz, '{}'
      FROM (VALUES (1, '2026-12-21T12:00Z'), (2, '2026-12-21T06:00Z'), (3, '2026-12-20T12:00Z')) AS state (clan_id, checked_at)
    `

    await database.sql`
      INSERT INTO clans.roster_state (clan_id, checked_at, check_provenance, last_success_at, last_success_provenance)
      SELECT clan_id, '2026-12-22T10:00Z', '{}', '2026-12-22T10:00Z', '{}' FROM clans.clans
    `

    expect((await refresh()).calls).toEqual(['profile 3', 'profile 2', 'profile 1'])
  })

  test('goes on when only one of the two guild pages is broken, and says why', async () => {
    await saveGuilds([1, 2, 3, 4])

    const { calls, failures } = await refresh((_clanId, section) => (section === 'roster' ? 'missing' : 'found'))

    expect(calls.filter((call) => call.startsWith('profile'))).toHaveLength(4)
    expect(failures).toHaveLength(4)
    expect(failures[0]).toEqual({ error: 'Error: ambiguous guild members 404', clanId: 1, section: 'roster' })
  })

  test('only counts guilds that fail in a row', async () => {
    await saveGuilds([1, 2, 3, 4, 5])

    const { summary } = await refresh((clanId) => (clanId === 3 ? 'found' : 'missing'))

    expect(summary).toMatchObject({ refreshed: 1, failed: 4 })
  })

  test('takes V1 to be down after three failing guilds in a row', async () => {
    await saveGuilds([1, 2, 3, 4])

    const { outcome, calls, summary } = await refresh(() => 'missing')

    expect(outcome).toBe('succeeded')
    expect(summary).toMatchObject({ due: 4, refreshed: 0, failed: 3 })
    expect(calls).not.toContain('profile 4')
  })

  test('stops at a rate limit without failing the run', async () => {
    await saveGuilds([1, 2])

    const { outcome, calls } = await refresh(() => 'rate-limited')

    expect(outcome).toBe('succeeded')
    expect(calls).toEqual(['profile 1'])
  })

  test('gives the slot back when V1 is slow', async () => {
    await saveGuilds([1, 2, 3])

    const { outcome, calls } = await refresh(undefined, noon, [], clanLeaderboardRefreshLimitMs / 4)

    expect(outcome).toBe('succeeded')
    expect(calls).toEqual(['profile 1', 'roster 1', 'profile 2', 'roster 2'])
    expect(await readRatings()).toHaveLength(3)
  })

  test('rates each guild by its members, also when V1 is down', async () => {
    const ratings = [
      { brawlhallaId: 100, rating: 2100, tier: 'Diamond', mainLegend: 'bodvar' },
      { brawlhallaId: 999, rating: 2400, tier: 'Diamond', mainLegend: 'ada' },
    ]

    await saveGuilds([10, 20])
    await refresh()

    const { waitedMs } = await refresh(() => 'missing', hoursAfterNoon(30), ratings)
    const ratedAt = new Date(Date.parse(hoursAfterNoon(30)) + waitedMs)
    const noTopPlayer = { topPlayerId: null, topRating: null, topLegend: null }

    expect(await readRatings()).toEqual([
      {
        clanId: 10,
        ratedAt,
        ratedMembers: 1,
        averageRating: 2100,
        diamond: 1,
        topPlayerId: 100,
        topRating: 2100,
        topLegend: 'bodvar',
      },
      { clanId: 20, ratedAt, ratedMembers: 0, averageRating: null, diamond: 0, ...noTopPlayer },
    ])
  })

  test('keeps newer ratings that another worker saved', async () => {
    await saveGuilds([10])
    await refresh(undefined, hoursAfterNoon(2))
    await refresh(undefined, hoursAfterNoon(1), [{ brawlhallaId: 100, rating: 1500, tier: 'Gold 1', mainLegend: null }])

    expect(await readRatings()).toMatchObject([{ ratedAt: new Date(hoursAfterNoon(2)), ratedMembers: 0 }])
  })

  test('rates the guilds rated longest ago first, those never rated before them', async () => {
    const guilds = Array.from({ length: clansRatedPerRun + 1 }, (_, index) => index + 1)

    await saveGuilds(guilds)
    await refresh(() => 'rate-limited')
    expect(await readRatings()).toHaveLength(clansRatedPerRun)

    await refresh(() => 'rate-limited', hoursAfterNoon(1))

    const rated = await readRatings()
    const justRated = rated.filter(({ ratedAt }) => ratedAt.toISOString() === hoursAfterNoon(1))

    expect(rated).toHaveLength(clansRatedPerRun + 1)
    expect(justRated).toHaveLength(clansRatedPerRun)
    expect(justRated.at(-1)?.clanId).toBe(clansRatedPerRun + 1)
  })

  test('asks nothing more when another worker takes the run over while it waits', async () => {
    await saveGuilds([1, 2])

    const takeOver = (delayMs: number) => (delayMs === sharedErrorMs ? takeLeaseOver() : undefined)
    const { outcome, calls } = await refresh(() => 'missing', noon, [], 0, takeOver)

    expect(outcome).toBe('lease_lost')
    expect(calls).toEqual(['profile 1'])
  })

  test('does not ask again once the run is out of time', async () => {
    await saveGuilds([1, 2])

    const { calls } = await refresh(() => 'missing', noon, [], clanLeaderboardRefreshLimitMs)

    expect(calls).toEqual(['profile 1', 'roster 1'])
  })

  test('stops once another worker has taken the run over', async () => {
    await saveGuilds([1, 2])

    const { outcome, calls } = await refresh((clanId) => (clanId === 1 ? 'lease-lost' : 'found'))

    expect(outcome).toBe('lease_lost')
    expect(calls).toEqual(['profile 1'])
  })
})

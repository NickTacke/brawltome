import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'bun:test'
import type { TestDatabase } from '@brawltome/foundation/testing'
import { createTestDatabase } from '@brawltome/foundation/testing'
import { queueModule } from '@brawltome/queue'
import postgres from 'postgres'
import { createPostgresLeaderboardPlayerNames, createPostgresPlayerNameVerifications, playerModule } from '../index'

let database: TestDatabase
let control: ReturnType<typeof postgres>
let connectionString = ''
let verifications: ReturnType<typeof createPostgresPlayerNameVerifications>

const now = new Date('2026-10-05T12:00:00Z')
const hourMs = 60 * 60 * 1000
const dayMs = 24 * hourMs
const ago = (ms: number) => new Date(now.getTime() - ms)
const policy = { now, perWindow: 24, windowMs: 15 * 60 * 1000, dedupeMs: 14 * dayMs, staleRecheckMs: 60 * dayMs }

const ids = async (input: Partial<typeof policy> & { demandIds?: number[] } = {}) =>
  (await verifications.candidates({ ...policy, ...input })).candidates.map(({ brawlhallaId }) => brawlhallaId)

beforeAll(async () => {
  database = await createTestDatabase({
    label: 'player_name_verification',
    modules: [queueModule, playerModule],
  })

  connectionString = database.connectionString
  control = postgres(connectionString, { max: 1, onnotice: () => {} })
  verifications = createPostgresPlayerNameVerifications(database)
}, 20_000)

afterAll(async () => {
  await control?.end()
  await database?.drop()
})

beforeEach(async () => {
  await control`
    TRUNCATE players.ranked_profiles, players.career_profiles, players.leaderboard_name_observations,
      players.teammate_name_signals, players.name_verifications CASCADE
  `
})

async function ranked(
  brawlhallaId: number,
  name: string,
  observedAt: string | Date,
  standing: { rating?: number; globalRank?: number | null } = {},
) {
  await control`
    INSERT INTO players.ranked_profiles
      (brawlhalla_id, player_name, checked_at, last_success_at, region, rating, peak_rating, tier, wins, games,
       global_rank)
    VALUES (${brawlhallaId}, ${name}, ${observedAt}, ${observedAt}, 'EU', ${standing.rating ?? 2000}, 2100,
      'Diamond', 1, 2, ${standing.globalRank ?? null})
    ON CONFLICT (brawlhalla_id) DO UPDATE
    SET player_name = EXCLUDED.player_name, last_success_at = EXCLUDED.last_success_at
  `
}

async function career(brawlhallaId: number, name: string, observedAt: string) {
  await control`
    INSERT INTO players.career_profiles
      (brawlhalla_id, player_name, checked_at, last_success_at, xp, level, xp_percentage, games, wins,
       match_time, damage_bomb, damage_mine, damage_spikeball, damage_sidekick, snowball_hits, bomb_kos,
       mine_kos, spikeball_kos, sidekick_kos, snowball_kos)
    VALUES
      (${brawlhallaId}, ${name}, ${observedAt}, ${observedAt}, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0)
  `
}

async function board(brawlhallaId: number, name: string, observedAt: string | Date, previous: string | null = null) {
  await control`
    INSERT INTO players.leaderboard_name_observations (brawlhalla_id, player_name, observed_at, previous_player_name)
    VALUES (${brawlhallaId}, ${name}, ${observedAt}, ${previous})
    ON CONFLICT (brawlhalla_id) DO UPDATE
    SET player_name = EXCLUDED.player_name, observed_at = EXCLUDED.observed_at,
      previous_player_name = EXCLUDED.previous_player_name
  `
}

async function teamName(brawlhallaId: number, name: string, observedAt: string | Date) {
  await control`
    INSERT INTO players.teammate_name_signals (brawlhalla_id, player_name, profile_brawlhalla_id, observed_at)
    VALUES (${brawlhallaId}, ${name}, 700, ${observedAt})
    ON CONFLICT (brawlhalla_id) DO UPDATE
    SET player_name = EXCLUDED.player_name, observed_at = EXCLUDED.observed_at
  `
}

async function attempt(
  brawlhallaId: number,
  name: string,
  checkedAt: Date,
  outcome: 'pending' | 'renamed' | 'confirmed_stale' | 'failed',
  options: { failures?: number; observedAt?: string | Date; spent?: boolean } = {},
) {
  await control`
    INSERT INTO players.name_verifications
      (brawlhalla_id, player_name, v0_name, v0_observed_at, observed_at, checked_at, outcome, spent, failures)
    VALUES (${brawlhallaId}, ${name}, 'Old', '2026-06-01T00:00:00Z', ${options.observedAt ?? '2026-10-05T00:00:00Z'},
      ${checkedAt}, ${outcome}, ${options.spent ?? true}, ${options.failures ?? 0})
  `
}

describe('Player name verification candidates', () => {
  test('selects only leaderboard names newer than and different from the live V0 name', async () => {
    await ranked(1, 'Old Name', '2026-06-01T00:00:00Z')
    await board(1, 'New Name', '2026-10-05T00:00:00Z')
    // Same name, and the same name through UTF-8-as-Latin-1 mojibake, are matches.
    await ranked(2, 'Same', '2026-06-01T00:00:00Z')
    await board(2, 'Same', '2026-10-05T00:00:00Z')
    await ranked(3, 'Müller', '2026-06-01T00:00:00Z')
    await board(3, 'MÃ¼ller', '2026-10-05T00:00:00Z')
    // A V0 refresh after the leaderboard observation already settled it: the V1 name is the cached one.
    await ranked(4, 'Fresh V0', '2026-10-05T06:00:00Z')
    await board(4, 'Cached V1', '2026-10-05T00:00:00Z')
    // A fresh career snapshot settles it too.
    await ranked(5, 'Old Ranked', '2026-06-01T00:00:00Z')
    await career(5, 'Fresh Career', '2026-10-05T06:00:00Z')
    await board(5, 'Cached V1', '2026-10-05T00:00:00Z')
    // Without a live V0 name the leaderboard name is already canonical.
    await board(6, 'Only Board', '2026-10-05T00:00:00Z')
    // A live V0 career snapshot alone is enough to verify; the executor's ranked refresh creates the ranked profile.
    await career(7, 'Career Only', '2026-06-01T00:00:00Z')
    await board(7, 'Board Name', '2026-10-05T00:00:00Z')

    expect(await verifications.candidates(policy)).toEqual({
      backlog: { rename_signal: 0, demand: 0, team_name: 0, other: 2 },
      candidates: [
        { brawlhallaId: 1, playerName: 'New Name', v0Name: 'Old Name' },
        { brawlhallaId: 7, playerName: 'Board Name', v0Name: 'Career Only' },
      ],
    })
  })

  test('orders rename signals, then demand, then standing and the oldest V0 observation', async () => {
    const stale = '2026-06-01T00:00:00Z'

    // Plain mismatches, ordered by global rank, rating, then V0 age.
    await ranked(1, 'A', stale, { rating: 1500 })
    await ranked(2, 'A', stale, { rating: 2900, globalRank: 3 })
    await ranked(3, 'A', stale, { rating: 2950, globalRank: 1 })
    await ranked(4, 'A', '2026-01-01T00:00:00Z', { rating: 1500 })
    for (const id of [1, 2, 3, 4]) {
      await board(id, 'B', '2026-10-05T00:00:00Z')
    }

    // V1 itself saw the rename away from the V0 name.
    await ranked(5, 'A', stale, { rating: 1000 })
    await board(5, 'B', '2026-10-05T00:00:00Z', 'A')
    await ranked(6, 'Müller', stale, { rating: 900 })
    await board(6, 'B', '2026-10-05T00:00:00Z', 'MÃ¼ller')
    // Demanded players, one whose leaderboard name changed between other cached names.
    await ranked(7, 'A', stale, { rating: 800 })
    await board(7, 'B', '2026-10-05T00:00:00Z')
    await ranked(8, 'A', stale, { rating: 700 })
    await board(8, 'B', '2026-10-05T00:00:00Z', 'C')
    // A changed-but-unconfirmed name ranks above mismatches present since the first observation.
    await ranked(9, 'A', stale, { rating: 600 })
    await board(9, 'B', '2026-10-05T00:00:00Z', 'C')

    expect(await ids({ demandIds: [7, 8] })).toEqual([5, 6, 8, 7, 9, 3, 2, 4, 1])

    expect((await verifications.candidates({ ...policy, demandIds: [7, 8] })).backlog).toEqual({
      rename_signal: 2,
      demand: 2,
      team_name: 0,
      other: 5,
    })
  })

  test('orders renames the leaderboard saw, then demand, then team names, then plain mismatches', async () => {
    const stale = '2026-06-01T00:00:00Z'

    await ranked(1, 'A', stale, { rating: 2950, globalRank: 1 })
    await board(1, 'B', '2026-10-05T00:00:00Z')
    await ranked(2, 'A', stale, { rating: 2900, globalRank: 2 })
    await board(2, 'B', '2026-10-05T00:00:00Z')
    await ranked(3, 'A', stale, { rating: 1000 })
    await board(3, 'B', '2026-10-05T00:00:00Z', 'A')
    // unranked and not demanded: only the team name puts this player ahead of the plain mismatches
    await ranked(4, 'A', stale, { rating: 500 })
    await teamName(4, 'B', '2026-10-05T00:00:00Z')
    // already refreshed since the team name was read, or the same name through mojibake: nothing to check
    await ranked(5, 'A', '2026-10-05T06:00:00Z')
    await teamName(5, 'B', '2026-10-05T00:00:00Z')
    await ranked(6, 'Müller', stale)
    await teamName(6, 'MÃ¼ller', '2026-10-05T00:00:00Z')
    // a demanded player stays in the demand tier whichever source the name came from
    await ranked(7, 'A', stale, { rating: 400 })
    await teamName(7, 'B', '2026-10-05T00:00:00Z')

    expect(await verifications.candidates({ ...policy, demandIds: [2, 7] })).toEqual({
      backlog: { rename_signal: 1, demand: 2, team_name: 1, other: 1 },
      candidates: [
        { brawlhallaId: 3, playerName: 'B', v0Name: 'A' },
        { brawlhallaId: 2, playerName: 'B', v0Name: 'A' },
        { brawlhallaId: 7, playerName: 'B', v0Name: 'A' },
        { brawlhallaId: 4, playerName: 'B', v0Name: 'A' },
        { brawlhallaId: 1, playerName: 'B', v0Name: 'A' },
      ],
    })
  })

  test('a player with a leaderboard name and a team name gets one check, for the better tier', async () => {
    const stale = '2026-06-01T00:00:00Z'

    // a team name ranks above a plain leaderboard mismatch, and one V0 call settles both
    await ranked(1, 'A', stale)
    await board(1, 'Cached', '2026-10-05T00:00:00Z')
    await teamName(1, 'B', '2026-10-05T00:00:00Z')
    // the two agree
    await ranked(2, 'A', stale)
    await board(2, 'B', '2026-10-05T00:00:00Z')
    await teamName(2, 'B', '2026-10-05T00:00:00Z')
    // a rename the leaderboard saw ranks above a team name with another name
    await ranked(3, 'A', stale)
    await board(3, 'Seen', '2026-10-05T00:00:00Z', 'A')
    await teamName(3, 'B', '2026-10-05T00:00:00Z')
    // in the same tier the leaderboard name is the one checked
    await ranked(4, 'A', stale)
    await board(4, 'Cached', '2026-10-05T00:00:00Z')
    await teamName(4, 'B', '2026-10-05T00:00:00Z')

    expect(await verifications.claim({ ...policy, demandIds: [4] })).toEqual({
      backlog: { rename_signal: 1, demand: 1, team_name: 2, other: 0 },
      usedInWindow: 0,
      claimed: [
        { brawlhallaId: 3, playerName: 'Seen', v0Name: 'A' },
        { brawlhallaId: 4, playerName: 'Cached', v0Name: 'A' },
        { brawlhallaId: 1, playerName: 'B', v0Name: 'A' },
        { brawlhallaId: 2, playerName: 'B', v0Name: 'A' },
      ],
    })
  })

  test('a player with a claim in flight is not claimed again for another name', async () => {
    const stale = '2026-06-01T00:00:00Z'

    await ranked(1, 'A', stale)
    await board(1, 'Cached', '2026-10-05T00:00:00Z')
    await teamName(1, 'B', '2026-10-05T00:00:00Z')
    await ranked(2, 'A', stale)
    await board(2, 'B', '2026-10-05T00:00:00Z')

    expect((await verifications.claim({ ...policy, perWindow: 1 })).claimed).toEqual([
      { brawlhallaId: 1, playerName: 'B', v0Name: 'A' },
    ])

    // the operation for "B" is still queued: a claim for "Cached" would find it active and hold a slot for a day
    expect(await verifications.claim(policy)).toEqual({
      backlog: { rename_signal: 0, demand: 0, team_name: 0, other: 1 },
      usedInWindow: 1,
      claimed: [{ brawlhallaId: 2, playerName: 'B', v0Name: 'A' }],
    })
  })
})

describe('Player name verification suppression', () => {
  test('a confirmed stale name is not rechecked until the leaderboard moves or 60 days pass', async () => {
    const observedAt = '2026-08-01T00:00:00Z'

    // Verified 30 days ago: V0 kept "Old", so the V0 observation is newer than the cached V1 name.
    await ranked(1, 'Old', ago(30 * dayMs))
    await board(1, 'Cached', observedAt)
    await attempt(1, 'Cached', ago(30 * dayMs), 'confirmed_stale', { observedAt })
    await ranked(2, 'Old', ago(61 * dayMs))
    await board(2, 'Cached', observedAt)
    await attempt(2, 'Cached', ago(61 * dayMs), 'confirmed_stale', { observedAt })
    // The leaderboard moved on to another name: a new pair.
    await ranked(3, 'Old', ago(30 * dayMs))
    await board(3, 'Another', ago(dayMs))
    await attempt(3, 'Cached', ago(30 * dayMs), 'confirmed_stale', { observedAt })
    // It flipped back to the stale name after showing another one.
    await ranked(4, 'Old', ago(20 * dayMs))
    await board(4, 'Cached', ago(dayMs))
    await attempt(4, 'Cached', ago(20 * dayMs), 'confirmed_stale', { observedAt })
    // ...but never more than once per pair inside the dedupe window.
    await ranked(5, 'Old', ago(10 * dayMs))
    await board(5, 'Cached', ago(dayMs))
    await attempt(5, 'Cached', ago(10 * dayMs), 'confirmed_stale', { observedAt })

    expect(await ids()).toEqual([2, 3, 4])
  })

  test('two stale team names that take turns cost one check each, then none until the recheck time', async () => {
    const start = new Date('2026-06-01T00:00:00Z')
    const day = (days: number) => new Date(start.getTime() + days * dayMs)

    const claimedOn = async (days: number) =>
      (await verifications.claim({ ...policy, now: day(days) })).claimed.map(({ playerName }) => playerName)

    // V0 keeps answering with the old name
    const disprove = async (name: string, days: number) => {
      await ranked(1, 'Old', day(days))
      await verifications.recordChecked(1, name)
    }

    await ranked(1, 'Old', day(0))
    await teamName(1, 'First Half', day(1))
    expect(await claimedOn(1)).toEqual(['First Half'])
    await disprove('First Half', 1)
    await teamName(1, 'Second Half', day(2))
    expect(await claimedOn(2)).toEqual(['Second Half'])
    await disprove('Second Half', 2)

    // each refresh of one of the two teammates flips the signal, also after the 14 day dedupe
    const flips: Array<[string, number]> = [
      ['First Half', 3],
      ['Second Half', 17],
      ['First Half', 18],
      ['Second Half', 32],
      ['First Half', 60],
    ]

    for (const [name, days] of flips) {
      await teamName(1, name, day(days))
      expect(await claimedOn(days)).toEqual([])
    }

    // 60 days after its check, a name that is still being shown is checked again: by then it may be true
    await teamName(1, 'First Half', day(62))
    expect(await claimedOn(62)).toEqual(['First Half'])
  })

  test('a disproved team name that no refresh shows again is left alone', async () => {
    const observedAt = ago(62 * dayMs)

    // unlike a leaderboard name, a stored team name says nothing about today
    await ranked(1, 'Old', ago(61 * dayMs))
    await teamName(1, 'Team Half', observedAt)
    await attempt(1, 'Team Half', ago(61 * dayMs), 'confirmed_stale', { observedAt })

    expect(await ids()).toEqual([])
  })

  test('failed checks back off for 1h, 6h, then 24h; pending claims hold for a day', async () => {
    const cases: Array<[number, number, number, boolean]> = [
      // [id, failures, hours since check, eligible]
      [1, 1, 0.5, false],
      [2, 1, 2, true],
      [3, 2, 2, false],
      [4, 2, 7, true],
      [5, 3, 23, false],
      [6, 7, 25, true],
    ]

    for (const [id, failures, hours] of cases) {
      await ranked(id, 'Old', '2026-06-01T00:00:00Z')
      await board(id, 'New', '2026-10-05T00:00:00Z')
      await attempt(id, 'New', ago(hours * hourMs), 'failed', { failures })
    }

    await ranked(7, 'Old', '2026-06-01T00:00:00Z')
    await board(7, 'New', '2026-10-05T00:00:00Z')
    await attempt(7, 'New', ago(23 * hourMs), 'pending')
    await ranked(8, 'Old', '2026-06-01T00:00:00Z')
    await board(8, 'New', '2026-10-05T00:00:00Z')
    await attempt(8, 'New', ago(25 * hourMs), 'pending')

    expect((await ids()).sort((left, right) => left - right)).toEqual([2, 4, 6, 8])
  })
})

describe('Player name verification claims', () => {
  test('claims at most the per-window cap, counting only spent checks in the rolling window', async () => {
    for (const id of [1, 2, 3, 4, 5, 6]) {
      await ranked(id, 'Old', '2026-06-01T00:00:00Z', { rating: 3000 - id })
      await board(id, 'New', '2026-10-05T00:00:00Z')
    }

    await attempt(100, 'Elsewhere', ago(5 * 60 * 1000), 'renamed')
    await attempt(101, 'Free', ago(5 * 60 * 1000), 'renamed', { spent: false })
    await attempt(102, 'Expired', ago(20 * 60 * 1000), 'renamed')

    const first = await verifications.claim({ ...policy, perWindow: 3 })

    expect(first).toEqual({
      backlog: { rename_signal: 0, demand: 0, team_name: 0, other: 6 },
      usedInWindow: 1,
      claimed: [
        { brawlhallaId: 1, playerName: 'New', v0Name: 'Old' },
        { brawlhallaId: 2, playerName: 'New', v0Name: 'Old' },
      ],
    })

    expect(await verifications.claim({ ...policy, perWindow: 3 })).toEqual({
      backlog: { rename_signal: 0, demand: 0, team_name: 0, other: 4 },
      usedInWindow: 3,
      claimed: [],
    })

    // Unexecuted claims keep counting however long they wait, so settle the first batch before the window rolls.
    await verifications.recordChecked(1, 'New')
    await verifications.recordChecked(2, 'New')
    const later = await verifications.claim({ ...policy, now: new Date(now.getTime() + 16 * 60 * 1000) })

    expect(later.claimed.map(({ brawlhallaId }) => brawlhallaId)).toEqual([3, 4, 5, 6])

    await verifications.release(3, 'New')

    expect((await verifications.claim({ ...policy, now: new Date(now.getTime() + 17 * 60 * 1000) })).claimed).toEqual([
      { brawlhallaId: 3, playerName: 'New', v0Name: 'Old' },
    ])
  })

  test('claims still pending count toward the window even when queue delay outlasts it', async () => {
    for (const id of [1, 2, 3]) {
      await ranked(id, 'Old', '2026-06-01T00:00:00Z', { rating: 3000 - id })
      await board(id, 'New', '2026-10-05T00:00:00Z')
    }

    await attempt(100, 'Delayed A', ago(40 * 60 * 1000), 'pending')
    await attempt(101, 'Delayed B', ago(30 * 60 * 1000), 'pending')
    // Past the pending hold the claim is abandoned and no longer counts.
    await attempt(102, 'Abandoned', ago(25 * hourMs), 'pending')

    const blocked = await verifications.claim({ ...policy, perWindow: 2 })

    expect(blocked.claimed).toEqual([])
    expect(blocked.usedInWindow).toBe(2)
    const open = await verifications.claim({ ...policy, perWindow: 3 })

    expect(open.claimed.map(({ brawlhallaId }) => brawlhallaId)).toEqual([1])
  })

  test('records renamed, confirmed stale, and failed outcomes', async () => {
    await ranked(1, 'Old One', '2026-06-01T00:00:00Z')
    await board(1, 'New One', '2026-10-05T00:00:00Z')
    await ranked(2, 'Old Two', '2026-06-01T00:00:00Z')
    await board(2, 'Cached Two', '2026-10-05T00:00:00Z')
    await ranked(3, 'Old Three', '2026-06-01T00:00:00Z')
    await board(3, 'New Three', '2026-10-05T00:00:00Z')
    expect((await verifications.claim(policy)).claimed).toHaveLength(3)

    // The verification's ranked refresh rewrote the profiles: 1 renamed, 2 kept its old name.
    await ranked(1, 'New One', now)
    await ranked(2, 'Old Two', now)

    expect(await verifications.recordChecked(1, 'New One')).toBe('renamed')
    expect(await verifications.recordChecked(2, 'Cached Two')).toBe('confirmed_stale')
    expect(await verifications.recordFailed(3, 'New Three')).toBe('failed')

    const rows = await control<Array<{ outcome: string; failures: number; spent: boolean }>>`
      SELECT outcome, failures, spent FROM players.name_verifications ORDER BY brawlhalla_id
    `

    expect([...rows]).toEqual([
      { outcome: 'renamed', failures: 0, spent: true },
      { outcome: 'confirmed_stale', failures: 0, spent: true },
      { outcome: 'failed', failures: 1, spent: true },
    ])

    expect((await verifications.candidates(policy)).candidates).toEqual([])
  })

  test('a normal ranked refresh after the claim resolves it for free; a moved leaderboard drops it', async () => {
    await ranked(1, 'Old', '2026-06-01T00:00:00Z')
    await board(1, 'New', '2026-10-05T00:00:00Z')
    await ranked(2, 'Old', '2026-06-01T00:00:00Z')
    await board(2, 'Cached', '2026-10-05T00:00:00Z')
    await ranked(3, 'Old', '2026-06-01T00:00:00Z')
    await board(3, 'New', '2026-10-05T00:00:00Z')
    await ranked(4, 'Old', '2026-06-01T00:00:00Z')
    await board(4, 'New', '2026-10-05T00:00:00Z')
    expect((await verifications.claim(policy)).claimed).toHaveLength(4)

    // A profile visit refreshed players 1 and 2 before the verification ran.
    await ranked(1, 'New', '2026-10-05T11:00:00Z')
    await ranked(2, 'Old', '2026-10-05T11:00:00Z')
    await board(3, 'Newer', '2026-10-05T11:00:00Z')

    expect(await verifications.prepare(1, 'New')).toEqual({ state: 'resolved', outcome: 'renamed' })
    expect(await verifications.prepare(2, 'Cached')).toEqual({ state: 'resolved', outcome: 'confirmed_stale' })
    expect(await verifications.prepare(3, 'New')).toEqual({ state: 'obsolete' })
    expect(await verifications.prepare(4, 'New')).toEqual({ state: 'needed' })

    const rows = await control<Array<{ brawlhalla_id: number; outcome: string; spent: boolean }>>`
      SELECT brawlhalla_id, outcome, spent FROM players.name_verifications ORDER BY brawlhalla_id
    `

    expect([...rows]).toEqual([
      { brawlhalla_id: 1, outcome: 'renamed', spent: false },
      { brawlhalla_id: 2, outcome: 'confirmed_stale', spent: false },
      { brawlhalla_id: 4, outcome: 'pending', spent: true },
    ])

    expect((await verifications.claim(policy)).usedInWindow).toBe(1)
  })

  test('a claim for a team name stays needed while a team name still shows it', async () => {
    await ranked(1, 'Old', '2026-06-01T00:00:00Z')
    await teamName(1, 'New', '2026-10-05T00:00:00Z')
    await ranked(2, 'Old', '2026-06-01T00:00:00Z')
    await teamName(2, 'New', '2026-10-05T00:00:00Z')
    // a cached leaderboard name beside the team name does not make the claim obsolete
    await ranked(3, 'Old', '2026-06-01T00:00:00Z')
    await board(3, 'Old', '2026-10-04T00:00:00Z')
    await teamName(3, 'New', '2026-10-05T00:00:00Z')
    expect((await verifications.claim(policy)).claimed).toHaveLength(3)

    await teamName(2, 'Newer', '2026-10-05T11:00:00Z')

    expect(await verifications.prepare(1, 'New')).toEqual({ state: 'needed' })
    expect(await verifications.prepare(2, 'New')).toEqual({ state: 'obsolete' })
    expect(await verifications.prepare(3, 'New')).toEqual({ state: 'needed' })
  })

  test('leaderboard scans remember the name a player was seen with before a change', async () => {
    const names = createPostgresLeaderboardPlayerNames(database)

    await names.applyLeaderboardNames({ observedAt: ago(hourMs), players: [{ brawlhallaId: 1, name: 'First' }] })
    await names.applyLeaderboardNames({ observedAt: now, players: [{ brawlhallaId: 1, name: 'Second' }] })

    const [row] = await control<Array<{ player_name: string; previous_player_name: string | null }>>`
      SELECT player_name, previous_player_name FROM players.leaderboard_name_observations
    `

    expect(row).toEqual({ player_name: 'Second', previous_player_name: 'First' })
  })
})

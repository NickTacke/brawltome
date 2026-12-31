import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import type { TestDatabase } from '@brawltome/foundation/testing'
import { createTestDatabase } from '@brawltome/foundation/testing'
import { readClanOnBoards } from '../db/read-clan-board'
import { clanTestModules } from './test-modules'

type StoredGuild = {
  clanId: number
  guildPoints: string | null
  clanXp: string
  clanLifetimeXp: string
}

// frost has the most current xp, so adding clan_xp on top of the stored lifetime xp would put it first; ember's
// lifetime xp starts with a lower digit, so comparing the values as text would put it behind frost and gale
const ember: StoredGuild = {
  clanId: 7001,
  guildPoints: '500',
  clanXp: '10',
  clanLifetimeXp: '1801439850948198711110',
}

const frost: StoredGuild = {
  clanId: 7002,
  guildPoints: '500',
  clanXp: '1000000000000000000000',
  clanLifetimeXp: '900000000000000000000',
}

const gale: StoredGuild = { clanId: 7003, guildPoints: '90', clanXp: '10', clanLifetimeXp: '900000000000000000000' }
const haze: StoredGuild = { clanId: 7004, guildPoints: null, clanXp: '10', clanLifetimeXp: '100' }

// ivy has two snapshots, but not in consecutive weeks
const ivy: StoredGuild = { clanId: 7006, guildPoints: '20', clanXp: '1', clanLifetimeXp: '1' }

const identityOnlyClanId = 7005
const unknownClanId = 7999

// the newest board ranks the week that ended on this day
const weekEnding = '2026-12-24'
const weekBefore = '2026-12-17'

// the guild points each guild had at each weekly snapshot; ember and frost both earn 60 above 2^53, gale's points
// drop and haze has only the latest week
const weeklySnapshots = [
  { weekStarting: '2026-12-10', completed: true, points: [[ivy.clanId, '10']] },
  {
    weekStarting: weekBefore,
    completed: true,
    points: [
      [ember.clanId, '900719925474099300000'],
      [frost.clanId, '900719925474099300000'],
      [gale.clanId, '300'],
    ],
  },
  {
    weekStarting: weekEnding,
    completed: true,
    points: [
      [ember.clanId, '900719925474099300060'],
      [frost.clanId, '900719925474099300060'],
      [gale.clanId, '250'],
      [haze.clanId, '50'],
      [ivy.clanId, '20'],
    ],
  },
] as const

// the same two weeks as ember's, but the earlier one never finished, so its points may be from any later day
const partialSnapshots = [
  { weekStarting: weekBefore, completed: false, points: [[ember.clanId, '100']] },
  { weekStarting: weekEnding, completed: true, points: [[ember.clanId, '160']] },
] as const

type WeeklySnapshotFixture = {
  weekStarting: string
  completed: boolean
  points: ReadonlyArray<readonly [number, string]>
}

let database: TestDatabase
let emptyDatabase: TestDatabase
let partialDatabase: TestDatabase

async function storeGuild(guild: StoredGuild, target: TestDatabase = database): Promise<void> {
  await target.sql`INSERT INTO clans.clans (clan_id) VALUES (${guild.clanId})`

  await target.sql`
    INSERT INTO clans.profiles (clan_id, clan_name, clan_create_date, clan_xp, clan_lifetime_xp, guild_points)
    VALUES (${guild.clanId}, ${`Guild ${guild.clanId}`}, '2024-01-01T00:00:00.000Z', ${guild.clanXp},
            ${guild.clanLifetimeXp}, ${guild.guildPoints})
  `
}

async function storeWeeklySnapshots(
  weeks: readonly WeeklySnapshotFixture[] = weeklySnapshots,
  target: TestDatabase = database,
): Promise<void> {
  await target.sql`
    INSERT INTO clans.leaderboard_ranks (collected_on, clan_id, rank, week_ending)
    VALUES ('2026-12-26', ${ember.clanId}, 1, ${weekEnding})
  `

  for (const week of weeks) {
    await target.sql`
      INSERT INTO clans.weekly_snapshot_runs (week_starting, completed_at)
      VALUES (${week.weekStarting}, ${week.completed ? new Date() : null})
    `

    for (const [clanId, guildPoints] of week.points) {
      await target.sql`
        INSERT INTO clans.weekly_snapshots (week_starting, clan_id, guild_points, taken_at)
        VALUES (${week.weekStarting}, ${clanId}, ${guildPoints}, ${week.weekStarting})
      `
    }
  }
}

async function placesOf(clanId: number) {
  return (await readClanOnBoards(database, clanId, new Date()))?.places
}

async function lastWeekOf(clanId: number, target: TestDatabase = database) {
  return (await readClanOnBoards(target, clanId, new Date()))?.row.lastWeekPoints
}

beforeAll(async () => {
  database = await createTestDatabase({ label: 'clan_places', modules: clanTestModules })
  emptyDatabase = await createTestDatabase({ label: 'clan_places_empty', modules: clanTestModules })
  partialDatabase = await createTestDatabase({ label: 'clan_places_partial', modules: clanTestModules })

  for (const guild of [ember, frost, gale, haze, ivy]) {
    await storeGuild(guild)
  }

  await storeWeeklySnapshots()
  await storeGuild(ember, emptyDatabase)
  await storeGuild(ember, partialDatabase)
  await storeWeeklySnapshots(partialSnapshots, partialDatabase)

  await database.sql`INSERT INTO clans.clans (clan_id) VALUES (${identityOnlyClanId})`
}, 20_000)

afterAll(async () => {
  await database?.drop()
  await emptyDatabase?.drop()
  await partialDatabase?.drop()
}, 20_000)

describe('the places of a guild', () => {
  test('come from its points, highest first, and tied guilds share one', async () => {
    expect((await placesOf(ember.clanId))?.allTime).toBe(1)
    expect((await placesOf(frost.clanId))?.allTime).toBe(1)
    expect((await placesOf(gale.clanId))?.allTime).toBe(3)
  })

  test('come from the stored lifetime xp, without adding current xp', async () => {
    expect((await placesOf(ember.clanId))?.xp).toBe(1)
    expect((await placesOf(frost.clanId))?.xp).toBe(2)
    expect((await placesOf(gale.clanId))?.xp).toBe(2)
    expect((await placesOf(haze.clanId))?.xp).toBe(4)
  })

  test('are null for points a guild does not have', async () => {
    expect(await placesOf(haze.clanId)).toEqual({ thisWeek: null, allTime: null, xp: 4, averageElo: null })
  })

  test('are not there for an unknown guild, or one whose profile was never fetched', async () => {
    expect(await readClanOnBoards(database, unknownClanId, new Date())).toBeNull()
    expect(await readClanOnBoards(database, identityOnlyClanId, new Date())).toBeNull()
  })
})

describe('the last week of a guild', () => {
  test('is what it earned between the week the board ranks and the one before', async () => {
    expect(await lastWeekOf(ember.clanId)).toBe('60')
    expect(await lastWeekOf(frost.clanId)).toBe('60')
  })

  test('is null for a guild whose points went down', async () => {
    expect(await lastWeekOf(gale.clanId)).toBeNull()
  })

  test('is null for a guild that was not counted the week before', async () => {
    expect(await lastWeekOf(haze.clanId)).toBeNull()
  })

  test('is null for a guild whose snapshots are not a week apart', async () => {
    expect(await lastWeekOf(ivy.clanId)).toBeNull()
  })

  test('is null when the count of the week before never finished', async () => {
    expect(await lastWeekOf(ember.clanId, partialDatabase)).toBeNull()
  })

  test('is null before any snapshot was taken', async () => {
    expect(await lastWeekOf(ember.clanId, emptyDatabase)).toBeNull()
  })
})

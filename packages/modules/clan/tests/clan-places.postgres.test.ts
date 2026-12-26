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

const dayMs = 24 * 60 * 60 * 1000

// weeks are dated from today, since a latest finished week more than 14 days old shows no figure
function daysAgo(days: number): string {
  return new Date(Date.now() - days * dayMs).toISOString().slice(0, 10)
}

// the guild points each guild had at each weekly snapshot; ember and frost both earn 60 above 2^53, gale's points
// drop and haze has only the latest week
const weeklySnapshots = [
  { weekStarting: daysAgo(18), completed: true, points: [[ivy.clanId, '10']] },
  {
    weekStarting: daysAgo(11),
    completed: true,
    points: [
      [ember.clanId, '900719925474099300000'],
      [frost.clanId, '900719925474099300000'],
      [gale.clanId, '300'],
    ],
  },
  {
    weekStarting: daysAgo(4),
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

// the same two weeks as ember's, but the latest finished one is over two weeks old
const staleSnapshots = [
  { weekStarting: daysAgo(22), completed: true, points: [[ember.clanId, '100']] },
  { weekStarting: daysAgo(15), completed: true, points: [[ember.clanId, '160']] },
] as const

// the same two weeks as ember's, but the earlier one never finished, so its points may be from any later day
const partialSnapshots = [
  { weekStarting: daysAgo(11), completed: false, points: [[ember.clanId, '100']] },
  { weekStarting: daysAgo(4), completed: true, points: [[ember.clanId, '160']] },
] as const

type WeeklySnapshotFixture = {
  weekStarting: string
  completed: boolean
  points: ReadonlyArray<readonly [number, string]>
}

let database: TestDatabase
let emptyDatabase: TestDatabase
let staleDatabase: TestDatabase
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
  for (const week of weeks) {
    await target.sql`
      INSERT INTO clans.weekly_snapshot_runs (week_starting, completed_at)
      VALUES (${week.weekStarting}, ${week.completed ? new Date() : null})
    `

    for (const [clanId, guildPoints] of week.points) {
      await target.sql`
        INSERT INTO clans.weekly_snapshots (week_starting, clan_id, guild_points)
        VALUES (${week.weekStarting}, ${clanId}, ${guildPoints})
      `
    }
  }
}

async function placesOf(clanId: number) {
  return (await readClanOnBoards(database, clanId))?.places
}

async function lastWeekOf(clanId: number, target: TestDatabase = database) {
  return (await readClanOnBoards(target, clanId))?.row.lastWeekPoints
}

beforeAll(async () => {
  database = await createTestDatabase({ label: 'clan_places', modules: clanTestModules })
  emptyDatabase = await createTestDatabase({ label: 'clan_places_empty', modules: clanTestModules })
  staleDatabase = await createTestDatabase({ label: 'clan_places_stale', modules: clanTestModules })
  partialDatabase = await createTestDatabase({ label: 'clan_places_partial', modules: clanTestModules })

  for (const guild of [ember, frost, gale, haze, ivy]) {
    await storeGuild(guild)
  }

  await storeWeeklySnapshots()
  await storeGuild(ember, emptyDatabase)
  await storeGuild(ember, staleDatabase)
  await storeWeeklySnapshots(staleSnapshots, staleDatabase)
  await storeGuild(ember, partialDatabase)
  await storeWeeklySnapshots(partialSnapshots, partialDatabase)

  await database.sql`INSERT INTO clans.clans (clan_id) VALUES (${identityOnlyClanId})`
}, 20_000)

afterAll(async () => {
  await database?.drop()
  await emptyDatabase?.drop()
  await staleDatabase?.drop()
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
    expect(await placesOf(haze.clanId)).toEqual({ allTime: null, xp: 4, averageElo: null })
  })

  test('are not there for an unknown guild, or one whose profile was never fetched', async () => {
    expect(await readClanOnBoards(database, unknownClanId)).toBeNull()
    expect(await readClanOnBoards(database, identityOnlyClanId)).toBeNull()
  })
})

describe('the last week of a guild', () => {
  test('is what it earned between the two latest finished weeks', async () => {
    expect(await lastWeekOf(ember.clanId)).toBe('60')
    expect(await lastWeekOf(frost.clanId)).toBe('60')
  })

  test('is null for a guild whose points went down', async () => {
    expect(await lastWeekOf(gale.clanId)).toBeNull()
  })

  test('is null for a guild with only the latest snapshot', async () => {
    expect(await lastWeekOf(haze.clanId)).toBeNull()
  })

  test('is null for a guild whose snapshots are not a week apart', async () => {
    expect(await lastWeekOf(ivy.clanId)).toBeNull()
  })

  test('is null when the latest finished week is more than 14 days old', async () => {
    expect(await lastWeekOf(ember.clanId, staleDatabase)).toBeNull()
  })

  test('is null when the week before the latest finished week never finished', async () => {
    expect(await lastWeekOf(ember.clanId, partialDatabase)).toBeNull()
  })

  test('is null before any snapshot was taken', async () => {
    expect(await lastWeekOf(ember.clanId, emptyDatabase)).toBeNull()
  })
})

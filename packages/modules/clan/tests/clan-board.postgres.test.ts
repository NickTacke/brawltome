import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import type { ClanBoardOrder } from '@brawltome/contracts'
import { clanBoardFindSchema, clanBoardSchema } from '@brawltome/contracts'
import type { TestDatabase } from '@brawltome/foundation/testing'
import { createTestDatabase } from '@brawltome/foundation/testing'
import { queueModule } from '@brawltome/queue'
import { findClansOnBoard, readClanBoard } from '../api/read-clan-board'
import { saveClanRatings } from '../db/save-clan-ratings'
import { saveLeaderboard } from '../db/save-leaderboard'
import type { MemberRating } from '../domain/clan-ratings'
import { rateClan } from '../domain/clan-ratings'
import { clanModule } from '../index'

type Guild = {
  clanId: number
  name: string
  clanXp?: string
  lifetimeXp?: string
  points?: string | null
  rank?: number
  previousRank?: number
  ratings?: number[]
}

// horns and rockwell tie in the weekly ranking, and the game leaves rank 3 out then
const horns: Guild = {
  clanId: 10,
  name: 'Horns',
  clanXp: '3020000',
  lifetimeXp: '9000000',
  points: '9007199254740993',
  rank: 2,
  previousRank: 1,
  ratings: Array.from({ length: 20 }, () => 1500),
}

const rockwell: Guild = { clanId: 11, name: 'Rockwell', clanXp: '3019999', points: '9007199254740992', rank: 2 }

// a few good players aren't a good guild
const solo: Guild = {
  clanId: 12,
  name: 'Horn Solo',
  points: null,
  rank: 4,
  ratings: Array.from({ length: 9 }, () => 2500),
}

const quiet: Guild = {
  clanId: 13,
  name: 'Quiet 4',
  lifetimeXp: '99000000',
  points: '5',
  ratings: Array.from({ length: 10 }, () => 1600),
}

// enough guilds for a second page
const fillers: Guild[] = Array.from({ length: 30 }, (_, index) => ({
  clanId: 100 + index,
  name: `Filler ${index}`,
  points: '1',
  rank: 50 + index,
}))

// the best average, on a guild whose profile was never fetched
const unnamedClanId = 999
const unnamedRatings = Array.from({ length: 20 }, () => 2400)

const guilds = [horns, rockwell, solo, quiet, ...fillers]

let database: TestDatabase

function memberId({ clanId }: Guild, index: number): number {
  return clanId * 1_000 + index
}

function memberRatings(guild: Guild): MemberRating[] {
  return (guild.ratings ?? []).map((rating, index) => ({
    brawlhallaId: memberId(guild, index),
    rating,
    tier: 'Gold 1',
    mainLegend: 'bodvar',
  }))
}

async function storeGuild(guild: Guild) {
  const { clanId, name, clanXp = '0', lifetimeXp = '1', points = '0' } = guild

  await database.sql`INSERT INTO clans.clans (clan_id) VALUES (${clanId})`

  await database.sql`
    INSERT INTO clans.profiles (clan_id, clan_name, clan_create_date, clan_xp, clan_lifetime_xp, guild_points)
    VALUES (${clanId}, ${name}, '2024-01-01T00:00:00.000Z', ${clanXp}, ${lifetimeXp}, ${points})
  `

  for (const [index] of (guild.ratings ?? []).entries()) {
    await database.sql`
      INSERT INTO clans.members (clan_id, brawlhalla_id, name, xp)
      VALUES (${clanId}, ${memberId(guild, index)}, ${`Member ${index}`}, '1')
    `
  }
}

async function storeWeeklyPoints(weekStarting: Date, points: string) {
  await database.sql`
    INSERT INTO clans.weekly_snapshot_runs (week_starting, completed_at) VALUES (${weekStarting}, now())
  `

  await database.sql`
    INSERT INTO clans.weekly_snapshots (week_starting, clan_id, guild_points)
    VALUES (${weekStarting}, ${horns.clanId}, ${points})
  `
}

function daysAgo(days: number): Date {
  return new Date(Date.now() - days * 24 * 60 * 60 * 1000)
}

async function placesBy(order: ClanBoardOrder) {
  const { entries } = await readClanBoard(database, { order, page: 1 })

  return entries.slice(0, 4).map(({ place, clanName }) => [place, clanName])
}

async function find(order: ClanBoardOrder, text: string) {
  const found = clanBoardFindSchema.parse(await findClansOnBoard(database, { order, text }))

  return found.map(({ place, clanName, page }) => [place, clanName, page])
}

beforeAll(async () => {
  database = await createTestDatabase({ label: 'clan_board', modules: [queueModule, clanModule] })

  for (const guild of guilds) {
    await storeGuild(guild)
  }

  // an older board, which no longer counts
  await saveLeaderboard(database, {
    collectedOn: '2026-12-21',
    entries: [{ clanId: quiet.clanId, rank: 1, previousRank: null }],
  })

  const ranked = guilds.flatMap(({ clanId, rank, previousRank = null }) =>
    rank === undefined ? [] : [{ clanId, rank, previousRank }],
  )

  // a guild on the board whose profile was never fetched
  await saveLeaderboard(database, {
    collectedOn: '2026-12-22',
    entries: [...ranked, { clanId: unnamedClanId, rank: 1, previousRank: null }],
  })

  const ratedGuilds = guilds.map((guild) => ({ clanId: guild.clanId, ...rateClan(memberRatings(guild)) }))

  const unnamedRating = rateClan(memberRatings({ clanId: unnamedClanId, name: '', ratings: unnamedRatings }))

  await saveClanRatings(database, new Date(), [...ratedGuilds, { clanId: unnamedClanId, ...unnamedRating }])
  await storeWeeklyPoints(daysAgo(11), '100')
  await storeWeeklyPoints(daysAgo(4), '350')
}, 30_000)

afterAll(async () => {
  await database?.drop()
}, 20_000)

describe('readClanBoard', () => {
  test('gives a guild everything its row shows', async () => {
    const board = clanBoardSchema.parse(await readClanBoard(database, { order: 'lastWeek', page: 1 }))

    expect(board.entries[0]).toEqual({
      place: 2,
      clanId: horns.clanId,
      clanName: 'Horns',
      tier: 5,
      memberCount: 20,
      memberLimit: 200,
      weekRank: 2,
      previousWeekRank: 1,
      lastWeekPoints: '250',
      guildPoints: '9007199254740993',
      lifetimeXp: '9000000',
      averageRating: 1500,
      ranks: { valhallan: 0, diamond: 0, platinum: 0, gold: 20, silverOrLower: 0 },
      topPlayer: { brawlhallaId: memberId(horns, 0), name: 'Member 0', rating: 1500, legend: 'bodvar' },
    })
  })

  test('leaves empty what is not known of a guild', async () => {
    const { entries } = await readClanBoard(database, { order: 'lastWeek', page: 1 })

    expect(entries[1]).toMatchObject({
      clanName: 'Rockwell',
      tier: 4,
      memberCount: 0,
      previousWeekRank: null,
      lastWeekPoints: null,
      averageRating: null,
      topPlayer: null,
    })
  })

  test("keeps the game's ranks for last week, from the newest board only", async () => {
    expect(await placesBy('lastWeek')).toEqual([
      [2, 'Horns'],
      [2, 'Rockwell'],
      [4, 'Horn Solo'],
      [50, 'Filler 0'],
    ])
  })

  test('ranks every stored guild by points as numbers, without those that have none', async () => {
    const { totalRows } = await readClanBoard(database, { order: 'allTime', page: 1 })

    expect(totalRows).toBe(guilds.length - 1)

    expect(await placesBy('allTime')).toEqual([
      [1, 'Horns'],
      [2, 'Rockwell'],
      [3, 'Quiet 4'],
      [4, 'Filler 0'],
    ])
  })

  test('ranks by lifetime xp', async () => {
    expect((await placesBy('xp')).slice(0, 2)).toEqual([
      [1, 'Quiet 4'],
      [2, 'Horns'],
    ])
  })

  test('ranks by average elo with enough rated members only', async () => {
    expect(await placesBy('averageElo')).toEqual([
      [1, 'Quiet 4'],
      [2, 'Horns'],
    ])
  })

  test('shows no points of last week while the snapshot of the ranked week is missing', async () => {
    // the newest snapshot is of 4 days ago, and a week later the board ranks the next one
    const weekAfterSnapshot = daysAgo(-3).toISOString().slice(0, 10)

    await saveLeaderboard(database, {
      collectedOn: weekAfterSnapshot,
      entries: [{ clanId: horns.clanId, rank: 1, previousRank: 2 }],
    })

    const { entries } = await readClanBoard(database, { order: 'lastWeek', page: 1 })

    await database.sql`DELETE FROM clans.leaderboard_ranks WHERE collected_on = ${weekAfterSnapshot}`

    expect(entries).toMatchObject([{ clanName: 'Horns', weekRank: 1, lastWeekPoints: null }])
  })

  test('shows no points of last week while the next week is being counted', async () => {
    const weekAfterSnapshot = daysAgo(-3)

    await database.sql`INSERT INTO clans.weekly_snapshot_runs (week_starting) VALUES (${weekAfterSnapshot})`

    const { entries } = await readClanBoard(database, { order: 'lastWeek', page: 1 })

    await database.sql`DELETE FROM clans.weekly_snapshot_runs WHERE completed_at IS NULL`

    expect(entries[0]).toMatchObject({ clanName: 'Horns', weekRank: 2, lastWeekPoints: null })
  })

  test('shows the points of last week until the day before the next week', async () => {
    const sixDaysAfterSnapshot = daysAgo(-2).toISOString().slice(0, 10)

    await saveLeaderboard(database, {
      collectedOn: sixDaysAfterSnapshot,
      entries: [{ clanId: horns.clanId, rank: 1, previousRank: 2 }],
    })

    const { entries } = await readClanBoard(database, { order: 'lastWeek', page: 1 })

    await database.sql`DELETE FROM clans.leaderboard_ranks WHERE collected_on = ${sixDaysAfterSnapshot}`

    expect(entries).toMatchObject([{ clanName: 'Horns', weekRank: 1, lastWeekPoints: '250' }])
  })

  test('cuts pages by row, and has no rows past the last page', async () => {
    const second = await readClanBoard(database, { order: 'lastWeek', page: 2 })
    const third = await readClanBoard(database, { order: 'lastWeek', page: 3 })

    expect(second.entries.map(({ place }) => place)).toEqual([77, 78, 79])
    expect(third).toMatchObject({ totalRows: 33, mostRatedMembers: 20, entries: [] })
  })

  test('drops a best player who has left the guild', async () => {
    await database.sql`DELETE FROM clans.members WHERE brawlhalla_id = ${memberId(solo, 0)}`

    const { entries } = await readClanBoard(database, { order: 'lastWeek', page: 1 })

    expect(entries[2]).toMatchObject({ clanName: 'Horn Solo', topPlayer: null })
  })
})

describe('findClansOnBoard', () => {
  test('finds part of a name in any case, from the top down', async () => {
    expect(await find('lastWeek', 'hORN')).toEqual([
      [2, 'Horns', 1],
      [4, 'Horn Solo', 1],
    ])
  })

  test('puts everyone at the asked place before a name with that number in it', async () => {
    expect(await find('allTime', '2')).toEqual([
      [2, 'Rockwell', 1],
      [4, 'Filler 2', 1],
      [4, 'Filler 12', 1],
      [4, 'Filler 20', 1],
      [4, 'Filler 21', 1],
      [4, 'Filler 22', 1],
      [4, 'Filler 23', 1],
    ])

    expect(await find('lastWeek', '#2')).toEqual([
      [2, 'Horns', 1],
      [2, 'Rockwell', 1],
    ])
  })

  test('gives the next place when nobody has the asked one, on the page it is on', async () => {
    expect(await find('lastWeek', '#5')).toEqual([[50, 'Filler 0', 1]])
    expect(await find('lastWeek', '#79')).toEqual([[79, 'Filler 29', 2]])
  })

  test('takes no place before the first', async () => {
    expect(await find('allTime', '#0')).toEqual([])
  })

  test('finds nothing past the end or by an unknown name', async () => {
    expect(await find('lastWeek', '#900')).toEqual([])
    expect(await find('averageElo', 'solo')).toEqual([])
  })
})

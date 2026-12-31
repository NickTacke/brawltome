import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from 'bun:test'
import type { ClanBoardOrder } from '@brawltome/contracts'
import { foundGuildsSchema } from '@brawltome/contracts'
import type { TestDatabase } from '@brawltome/foundation/testing'
import { createTestDatabase } from '@brawltome/foundation/testing'
import { findGuilds } from '../api/find-guilds'
import { readClanBoardPage, readClanOnBoards } from '../db/read-clan-board'
import { saveClanRatings } from '../db/save-clan-ratings'
import { saveLeaderboard } from '../db/save-leaderboard'
import type { MemberRating } from '../domain/clan-ratings'
import { rateClan } from '../domain/clan-ratings'
import { clanTestModules } from './test-modules'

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

type WeeklyPoints = { weekStarting: string; clanId: number; points: string | null; takenAt?: string }

async function startWeek(weekStarting: string, completedAt: Date | null) {
  await database.sql`
    INSERT INTO clans.weekly_snapshot_runs (week_starting, completed_at) VALUES (${weekStarting}, ${completedAt})
  `
}

async function storeWeeklyPoints({ weekStarting, clanId, points, takenAt = weekStarting }: WeeklyPoints) {
  await database.sql`
    INSERT INTO clans.weekly_snapshots (week_starting, clan_id, guild_points, taken_at)
    VALUES (${weekStarting}, ${clanId}, ${points}, ${takenAt})
  `
}

// the board of the week after, with both guilds on it
async function saveNextBoard() {
  await saveLeaderboard(database, {
    collectedOn: '2026-12-23',
    weekEnding: '2026-12-24',
    entries: [
      { clanId: horns.clanId, rank: 1, previousRank: 2 },
      { clanId: rockwell.clanId, rank: 2, previousRank: 2 },
    ],
  })
}

async function pointsByName() {
  const { rows } = await readBoard('lastWeek')

  return Object.fromEntries(rows.map(({ clanName, lastWeekPoints }) => [clanName, lastWeekPoints]))
}

// in the week that starts on 17 December
const now = new Date('2026-12-22T12:00:00.000Z')

function readBoard(order: ClanBoardOrder, page = 1, at = now) {
  return readClanBoardPage(database, { order, page, pageSize: 30, now: at })
}

async function placesBy(order: ClanBoardOrder) {
  const { rows } = await readBoard(order)

  return rows.slice(0, 4).map(({ place, clanName }) => [place, clanName])
}

async function find(order: ClanBoardOrder, text: string) {
  const found = foundGuildsSchema.parse(await findGuilds(database, { order, text }))

  return found.map(({ place, guild, position }) => [place, guild.name, position])
}

beforeAll(async () => {
  database = await createTestDatabase({ label: 'clan_board', modules: clanTestModules })

  for (const guild of guilds) {
    await storeGuild(guild)
  }

  // an older board, which no longer counts
  await saveLeaderboard(database, {
    collectedOn: '2026-12-21',
    weekEnding: '2026-12-17',
    entries: [{ clanId: quiet.clanId, rank: 1, previousRank: null }],
  })

  const ranked = guilds.flatMap(({ clanId, rank, previousRank = null }) =>
    rank === undefined ? [] : [{ clanId, rank, previousRank }],
  )

  // a guild on the board whose profile was never fetched
  await saveLeaderboard(database, {
    collectedOn: '2026-12-22',
    weekEnding: '2026-12-17',
    entries: [...ranked, { clanId: unnamedClanId, rank: 1, previousRank: null }],
  })

  const ratedGuilds = guilds.map((guild) => ({ clanId: guild.clanId, ...rateClan(memberRatings(guild)) }))

  const unnamedRating = rateClan(memberRatings({ clanId: unnamedClanId, name: '', ratings: unnamedRatings }))

  await saveClanRatings(database, new Date(), [...ratedGuilds, { clanId: unnamedClanId, ...unnamedRating }])
  await startWeek('2026-12-10', new Date())
  await startWeek('2026-12-17', new Date())
  await storeWeeklyPoints({ weekStarting: '2026-12-10', clanId: horns.clanId, points: '100' })
  await storeWeeklyPoints({ weekStarting: '2026-12-17', clanId: horns.clanId, points: '350' })
  await storeWeeklyPoints({ weekStarting: '2026-12-17', clanId: rockwell.clanId, points: '10' })
}, 30_000)

afterAll(async () => {
  await database?.drop()
}, 20_000)

describe('readClanBoardPage', () => {
  test('gives a guild everything its row shows', async () => {
    const { rows } = await readBoard('lastWeek')

    expect(rows[0]).toEqual({
      position: 1,
      place: 2,
      clanId: horns.clanId,
      clanName: 'Horns',
      clanXp: '3020000',
      memberCount: 20,
      weekRank: 2,
      previousWeekRank: 1,
      lastWeekPoints: '250',
      thisWeekPoints: null,
      guildPoints: '9007199254740993',
      lifetimeXp: '9000000',
      averageRating: 1500,
      ratedMembers: 20,
      valhallan: 0,
      diamond: 0,
      platinum: 0,
      gold: 20,
      silverOrLower: 0,
      topPlayerId: memberId(horns, 0),
      topPlayerName: 'Member 0',
      topRating: 1500,
      topLegend: 'bodvar',
      seenAt: null,
      membersSeenAt: null,
    })
  })

  test('leaves empty what is not known of a guild', async () => {
    const { rows } = await readBoard('lastWeek')

    expect(rows[1]).toMatchObject({
      clanName: 'Rockwell',
      memberCount: 0,
      previousWeekRank: null,
      lastWeekPoints: null,
      averageRating: null,
      ratedMembers: 0,
      topPlayerId: null,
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
    const { totalRows } = await readBoard('allTime')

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

  describe('while the next week is counted', () => {
    beforeEach(async () => {
      await startWeek('2026-12-24', null)
    })

    afterEach(async () => {
      await database.sql`DELETE FROM clans.weekly_snapshot_runs WHERE week_starting = '2026-12-24'`
      await database.sql`DELETE FROM clans.leaderboard_ranks WHERE collected_on = '2026-12-23'`
    })

    test('keeps the points of the ranked week until the game ranks the next one', async () => {
      await storeWeeklyPoints({ weekStarting: '2026-12-24', clanId: horns.clanId, points: '950' })

      expect(await pointsByName()).toMatchObject({ Horns: '250' })
    })

    test('shows the points of each guild as soon as it is counted', async () => {
      await saveNextBoard()
      expect(await pointsByName()).toEqual({ Horns: null, Rockwell: null })

      await storeWeeklyPoints({ weekStarting: '2026-12-24', clanId: horns.clanId, points: '950' })
      expect(await pointsByName()).toEqual({ Horns: '600', Rockwell: null })

      await storeWeeklyPoints({ weekStarting: '2026-12-24', clanId: rockwell.clanId, points: '30' })
      expect(await pointsByName()).toEqual({ Horns: '600', Rockwell: '20' })
    })

    test('shows no points for a guild that gave no answer, or was counted after the next week started', async () => {
      await saveNextBoard()
      await storeWeeklyPoints({ weekStarting: '2026-12-24', clanId: horns.clanId, points: null })

      await storeWeeklyPoints({
        weekStarting: '2026-12-24',
        clanId: rockwell.clanId,
        points: '30',
        takenAt: '2026-12-24T09:00:00.000Z',
      })

      expect(await pointsByName()).toEqual({ Horns: null, Rockwell: null })
    })
  })

  describe('this week', () => {
    const seen = '2026-12-31T12:00:00.000Z'
    const later = new Date('2026-12-31T13:00:00.000Z')

    // what a guild had when the week of 31 December started, and has now. all were seen after the start unless told
    // otherwise
    async function play(
      guild: Guild,
      opening: string | null,
      points: string,
      { seenAt = seen, takenAt = '2026-12-30T12:00Z' } = {},
    ) {
      const { clanId } = guild

      await storeWeeklyPoints({ weekStarting: '2026-12-31', clanId, points: opening, takenAt })
      await database.sql`UPDATE clans.profiles SET guild_points = ${points} WHERE clan_id = ${clanId}`

      await database.sql`
        INSERT INTO clans.profile_state (clan_id, checked_at, check_provenance, last_success_at, last_success_provenance)
        VALUES (${clanId}, ${seenAt}, '{}', ${seenAt}, '{}')
      `
    }

    async function thisWeek(at = later) {
      const { rows, totalRows } = await readBoard('thisWeek', 1, at)

      expect(totalRows).toBe(rows.length)

      return rows.map(({ place, clanName, thisWeekPoints }) => [place, clanName, thisWeekPoints])
    }

    beforeEach(async () => {
      await startWeek('2026-12-31', null)
    })

    afterEach(async () => {
      await database.sql`DELETE FROM clans.weekly_snapshot_runs WHERE week_starting = '2026-12-31'`
      await database.sql`DELETE FROM clans.profile_state`

      for (const { clanId, points = '0' } of guilds) {
        await database.sql`UPDATE clans.profiles SET guild_points = ${points} WHERE clan_id = ${clanId}`
      }
    })

    test('ranks what each guild earned since the week started, until the next one starts', async () => {
      await play(horns, '1000', '1040')
      await play(rockwell, '900719925474099300000', '900719925474099300060')
      await play(quiet, '5', '45')

      const standings = [
        [1, 'Rockwell', '60'],
        [2, 'Horns', '40'],
        [2, 'Quiet 4', '40'],
      ]

      expect(await thisWeek()).toEqual(standings)
      expect((await readClanOnBoards(database, quiet.clanId, later))?.places.thisWeek).toBe(2)
      expect(await thisWeek(new Date('2027-01-07T08:59:00.000Z'))).toEqual(standings)
      expect(await thisWeek(new Date('2027-01-07T09:00:00.000Z'))).toEqual([])
    })

    test('leaves out a guild that earned nothing yet, but knows it did', async () => {
      await play(horns, '1000', '1000')

      expect(await thisWeek()).toEqual([])

      const { rows } = await readBoard('allTime', 1, later)

      expect(rows.find(({ clanName }) => clanName === 'Horns')?.thisWeekPoints).toBe('0')
    })

    test('leaves out a guild whose points since the start are not known', async () => {
      await play(horns, '1000', '1040', { seenAt: '2026-12-31T08:59:00.000Z' })
      await play(rockwell, '1000', '1040', { takenAt: '2026-12-31T09:00:00.000Z' })
      await play(quiet, null, '1040')
      await play(solo, '1000', '900')

      expect(await thisWeek()).toEqual([])
    })
  })

  test('cuts pages by row, and has no rows past the last page', async () => {
    const second = await readBoard('lastWeek', 2)
    const third = await readBoard('lastWeek', 3)

    expect(second.rows.map(({ place }) => place)).toEqual([77, 78, 79])
    expect(third).toEqual({ totalRows: 33, rows: [] })
  })

  test('drops a best player who has left the guild', async () => {
    await database.sql`DELETE FROM clans.members WHERE brawlhalla_id = ${memberId(solo, 0)}`

    const { rows } = await readBoard('lastWeek')

    expect(rows[2]).toMatchObject({ clanName: 'Horn Solo', topPlayerId: null })
  })
})

describe('findGuilds', () => {
  test('finds part of a name in any case, from the top down', async () => {
    expect(await find('lastWeek', 'hORN')).toEqual([
      [2, 'Horns', 1],
      [4, 'Horn Solo', 3],
    ])
  })

  test('puts everyone at the asked place before a name with that number in it', async () => {
    expect(await find('allTime', '2')).toEqual([
      [2, 'Rockwell', 2],
      [4, 'Filler 2', 6],
      [4, 'Filler 12', 16],
      [4, 'Filler 20', 24],
      [4, 'Filler 21', 25],
      [4, 'Filler 22', 26],
      [4, 'Filler 23', 27],
    ])

    expect(await find('lastWeek', '#2')).toEqual([
      [2, 'Horns', 1],
      [2, 'Rockwell', 2],
    ])
  })

  test('gives the next place when nobody has the asked one, with the row it is on', async () => {
    expect(await find('lastWeek', '#5')).toEqual([[50, 'Filler 0', 4]])
    expect(await find('lastWeek', '#79')).toEqual([[79, 'Filler 29', 33]])
  })

  test('takes no place before the first', async () => {
    expect(await find('allTime', '#0')).toEqual([])
  })

  test('finds nothing past the end or by an unknown name', async () => {
    expect(await find('lastWeek', '#900')).toEqual([])
    expect(await find('averageElo', 'solo')).toEqual([])
  })
})

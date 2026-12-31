import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import type { ApiKeysRuntime } from '@brawltome/api-keys'
import { createSiteKey } from '@brawltome/api-keys'
import { apiKeysTestModules } from '@brawltome/api-keys/testing'
import { clanModule } from '@brawltome/clan'
import type { GuildAnswerContract, GuildsAnswerContract } from '@brawltome/contracts'
import { guildAnswerSchema, guildsAnswerSchema } from '@brawltome/contracts'
import type { TestDatabase } from '@brawltome/foundation/testing'
import { createTestDatabase, silentLogger } from '@brawltome/foundation/testing'
import type { Hono } from 'hono'
import { createOrpcRouter } from '../src/orpc/router'
import type { SeedClan, SeedMember, SeedProfile, SeedSection } from './fixtures/clans'
import { seedClan } from './fixtures/clans'
import { createRouterApp } from './fixtures/router-app'

const connectionString = process.env.DATABASE_URL
const pointsSeenAt = '2026-12-24T10:00:00.000Z'
const membersSeenAt = '2026-12-24T03:00:00.000Z'
const createdAt = '2020-06-06T07:49:27.000Z'
const joinedAt = '2021-01-02T03:04:05.000Z'

const horns = 101
const rockwell = 102
const quiet = 103
const neverFetched = 104

function profile(clanName: string, over: Partial<SeedProfile> = {}): SeedProfile {
  return {
    clanName,
    clanCreateDate: new Date(createdAt),
    clanXp: '3020000',
    clanLifetimeXp: '10',
    notice: null,
    tags: null,
    discordInviteCode: null,
    guildPoints: null,
    isRecruiting: null,
    ...over,
  }
}

function seen(source: 'v1-guild-stats' | 'v1-guild-members', time: string): SeedSection {
  const provenance = { source, outcome: 'success' } as const
  const at = new Date(time)

  return { checkedAt: at, checkProvenance: provenance, lastSuccessAt: at, lastSuccessProvenance: provenance }
}

// guilds from before we kept the time have a state without a success
const neverSeen: SeedSection = {
  checkedAt: new Date(pointsSeenAt),
  checkProvenance: { source: 'legacy-import', outcome: 'legacy-unknown' },
  lastSuccessAt: null,
  lastSuccessProvenance: null,
}

const leader: SeedMember = {
  brawlhallaId: 1,
  name: 'Ada Main',
  rank: 'Leader',
  joinDate: new Date(joinedAt),
  xp: '900',
  guildPoints: '80',
}

const member: SeedMember = {
  brawlhallaId: 2,
  name: 'JÃ¶rmungandr',
  rank: null,
  joinDate: null,
  xp: '5',
  guildPoints: null,
}

// horns and rockwell have the same guild points, and rockwell too few rated members for the elo order
const guilds: SeedClan[] = [
  {
    clanId: horns,
    profile: profile('Horns', {
      clanLifetimeXp: '30',
      notice: '   missÃµes semanais \r',
      tags: ['2v2'],
      discordInviteCode: '/horns ',
      guildPoints: '500',
      isRecruiting: true,
    }),
    profileState: seen('v1-guild-stats', pointsSeenAt),
    rosterState: seen('v1-guild-members', membersSeenAt),
    members: [member, leader],
  },
  {
    clanId: rockwell,
    profile: profile('Rockwell', { clanLifetimeXp: '20', guildPoints: '500' }),
    profileState: neverSeen,
    rosterState: null,
    members: [],
  },
  {
    clanId: quiet,
    profile: profile('Quiet'),
    profileState: neverSeen,
    rosterState: seen('v1-guild-members', membersSeenAt),
    members: [],
  },
  { clanId: neverFetched, profile: null, profileState: null, rosterState: null, members: [] },
]

describe.skipIf(!connectionString)('the public guild reads', () => {
  let database: TestDatabase
  let app: Hono
  let key: string

  function createApp() {
    const runtime: ApiKeysRuntime = {
      database,
      logger: silentLogger,
      apiKeys: { admitClient: async () => ({ outcome: 'admitted' }), usageReaders: [] },
    }

    return createRouterApp({
      router: createOrpcRouter([clanModule], runtime, {}),
      internalSecret: 'orpc-guilds-test-secret',
    })
  }

  async function seedGuilds() {
    const { sql } = database

    for (const guild of guilds) {
      await seedClan(database, guild)
    }

    await sql`
      INSERT INTO clans.leaderboard_ranks (collected_on, week_ending, clan_id, rank, previous_rank)
      VALUES
        ('2026-12-26', '2026-12-24', ${neverFetched}, 1, 1),
        ('2026-12-26', '2026-12-24', ${rockwell}, 2, null),
        ('2026-12-26', '2026-12-24', ${horns}, 4, 2)
    `

    // the counts at both ends of the week the board ranks
    await sql`
      INSERT INTO clans.weekly_snapshot_runs (week_starting, completed_at)
      VALUES ('2026-12-17', now()), ('2026-12-24', now())
    `

    await sql`
      INSERT INTO clans.weekly_snapshots (week_starting, clan_id, guild_points, taken_at)
      VALUES ('2026-12-17', ${horns}, 460, '2026-12-17'), ('2026-12-24', ${horns}, 500, '2026-12-24')
    `

    await sql`
      INSERT INTO clans.ratings
        (clan_id, average_rating, rated_members, valhallan, diamond, platinum, gold, silver_or_lower,
         top_player_id, top_rating, top_legend, rated_at)
      VALUES
        (${horns}, 1700, 10, 0, 1, 9, 0, 0, ${leader.brawlhallaId}, 2100, 'wu shang', now()),
        (${rockwell}, 2400, 9, 1, 8, 0, 0, 0, 777, 2500, 'ada', now())
    `
  }

  beforeAll(async () => {
    database = await createTestDatabase({ label: 'orpc_guilds', modules: [...apiKeysTestModules, clanModule] })

    await seedGuilds()

    const site = await database.sql.begin((transaction) =>
      createSiteKey(transaction, { site: 'partner', requestLimitPerWindow: 100 }),
    )

    key = site.key
    app = createApp()
  }, 30_000)

  afterAll(async () => {
    await database?.drop()
  }, 20_000)

  function get(path: string, headers: Record<string, string> = { authorization: `Bearer ${key}` }) {
    return app.fetch(new Request(`http://api.test/v1/guilds${path}`, { headers }))
  }

  async function guildOf(id: number): Promise<GuildAnswerContract['guild']> {
    const response = await get(`/${id}`)

    expect(response.status).toBe(200)

    const answer = (await response.json()) as GuildAnswerContract

    expect(guildAnswerSchema.parse(answer)).toEqual(answer)

    return answer.guild
  }

  async function listOf(query: string): Promise<GuildsAnswerContract> {
    const response = await get(query)

    expect(response.status).toBe(200)

    const answer = (await response.json()) as GuildsAnswerContract

    expect(guildsAnswerSchema.parse(answer)).toEqual(answer)

    return answer
  }

  async function placesOf(query: string) {
    const { standings } = await listOf(query)

    return standings.map(({ place, guild }) => [place, guild.name])
  }

  test('answers a guild with its points, places and members', async () => {
    expect(await guildOf(horns)).toEqual({
      id: horns,
      name: 'Horns',
      tier: 5,
      memberCount: 2,
      memberLimit: 200,
      guildPoints: 500,
      lifetimeXp: 30,
      lastWeek: { rank: 4, previousRank: 2, guildPoints: 40 },
      thisWeek: { guildPoints: null },
      oneVsOne: {
        averageRating: 1700,
        ratedMembers: 10,
        tiers: { valhallan: 0, diamond: 1, platinum: 9, gold: 0, silverOrLower: 0 },
        bestPlayer: {
          brawlhallaId: 1,
          name: 'Ada Main',
          mainLegend: { id: 29, name: 'Wu Shang' },
          rating: 2100,
        },
      },
      seenAt: pointsSeenAt,
      createdAt,
      message: 'missões semanais',
      tags: ['2v2'],
      discordInvite: 'https://discord.gg/horns',
      isRecruiting: true,
      places: { thisWeek: null, allTime: 1, xp: 1, averageElo: 1 },
      members: [
        { brawlhallaId: 1, name: 'Ada Main', role: 'Leader', joinedAt, xp: 900, guildPoints: 80 },
        { brawlhallaId: 2, name: 'Jörmungandr', role: null, joinedAt: null, xp: 5, guildPoints: null },
      ],
      membersSeenAt,
    })
  })

  test('says null for what we never saw, and leaves out a best player who left', async () => {
    expect(await guildOf(rockwell)).toMatchObject({
      memberCount: null,
      oneVsOne: { ratedMembers: 9, bestPlayer: null },
      seenAt: null,
      message: null,
      tags: [],
      discordInvite: null,
      places: { thisWeek: null, allTime: 1, xp: 2, averageElo: null },
      members: [],
      membersSeenAt: null,
    })

    expect(await guildOf(quiet)).toMatchObject({
      guildPoints: null,
      lastWeek: { rank: null, previousRank: null, guildPoints: null },
      oneVsOne: { averageRating: null, ratedMembers: 0, bestPlayer: null },
      places: { thisWeek: null, allTime: null, xp: 3, averageElo: null },
    })
  })

  test('tells an unknown number of members from none in the list too', async () => {
    const { standings } = await listOf('?order=xp')

    expect(standings.map(({ guild }) => [guild.name, guild.memberCount, guild.membersSeenAt])).toEqual([
      ['Horns', 2, membersSeenAt],
      ['Rockwell', null, null],
      ['Quiet', 0, membersSeenAt],
    ])
  })

  test("ranks by last week unless told otherwise, with the game's own ranks", async () => {
    expect(await listOf('')).toMatchObject({ order: 'lastWeek', guilds: 2, page: 1, pages: 1 })

    expect(await placesOf('')).toEqual([
      [2, 'Rockwell'],
      [4, 'Horns'],
    ])
  })

  test('ranks by the other orders, where tied guilds share a place', async () => {
    expect(await placesOf('?order=allTime')).toEqual([
      [1, 'Horns'],
      [1, 'Rockwell'],
    ])

    expect(await placesOf('?order=xp')).toEqual([
      [1, 'Horns'],
      [2, 'Rockwell'],
      [3, 'Quiet'],
    ])

    expect(await placesOf('?order=averageElo')).toEqual([[1, 'Horns']])
  })

  test('cuts the list into pages of the size asked for', async () => {
    expect(await listOf('?order=xp&perPage=2')).toMatchObject({ guilds: 3, page: 1, pages: 2 })
    expect(await placesOf('?order=xp&perPage=2&page=2')).toEqual([[3, 'Quiet']])
    expect(await placesOf('?order=xp&perPage=2&page=3')).toEqual([])
  })

  test('refuses a request without a key', async () => {
    expect((await get('', {})).status).toBe(401)
    expect((await get(`/${horns}`, {})).status).toBe(401)
  })

  test.each([
    ['?order=name', 400, 'INVALID_REQUEST', 'order has to be one of thisWeek, lastWeek, allTime, xp, averageElo'],
    ['?page=0', 400, 'INVALID_REQUEST', 'page has to be a whole number from 1 to 10000'],
    ['?perPage=101', 400, 'INVALID_REQUEST', 'perPage has to be a whole number from 1 to 100'],
    ['/horns', 400, 'INVALID_REQUEST', 'id has to be a guild id, like 1083041'],
    ['/999999', 404, 'GUILD_NOT_FOUND', 'We never saw a guild with this id'],
    [`/${neverFetched}`, 404, 'GUILD_NOT_FOUND', 'We never saw a guild with this id'],
  ])('says what %s got wrong', async (path, status, code, message) => {
    const response = await get(path)

    expect(response.status).toBe(status)
    expect(await response.json()).toMatchObject({ code, message })
  })
})

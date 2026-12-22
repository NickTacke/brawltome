import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import type { TestDatabase } from '@brawltome/foundation/testing'
import { createTestDatabase } from '@brawltome/foundation/testing'
import { queueModule } from '@brawltome/queue'
import { readClanStanding } from '../api/read-clan-standing'
import { readPlayerClanMembership } from '../api/read-player-clan-membership'
import { readRankedClans } from '../api/read-ranked-clans'
import { saveLeaderboard } from '../db/save-leaderboard'
import { clanModule } from '../index'

// the legacy xp in the lifetime figure is no part of a tier, so blue stays under purple's 3,020,000
const purple = { clanId: 9001, clanXp: '3020000', clanLifetimeXp: '3020000', guildPoints: '300', playerId: 1 }
const blue = { clanId: 9002, clanXp: '3019999', clanLifetimeXp: '9000000', guildPoints: '200', playerId: 2 }
const offBoard = { clanId: 9003, clanXp: '20000', clanLifetimeXp: '20000', guildPoints: '100', playerId: 3 }

let database: TestDatabase

async function storeGuild({ clanId, clanXp, clanLifetimeXp, guildPoints, playerId }: typeof purple): Promise<void> {
  await database.sql`INSERT INTO clans.clans (clan_id) VALUES (${clanId})`

  await database.sql`
    INSERT INTO clans.profiles (clan_id, clan_name, clan_create_date, clan_xp, clan_lifetime_xp, guild_points)
    VALUES (${clanId}, ${`Guild ${clanId}`}, '2024-01-01T00:00:00.000Z', ${clanXp}, ${clanLifetimeXp}, ${guildPoints})
  `

  await database.sql`INSERT INTO clans.members (clan_id, brawlhalla_id, xp) VALUES (${clanId}, ${playerId}, '1')`
}

beforeAll(async () => {
  database = await createTestDatabase({ label: 'clan_tier_and_week_rank', modules: [queueModule, clanModule] })

  for (const guild of [purple, blue, offBoard]) {
    await storeGuild(guild)
  }

  // only the newest board counts, so off board's old rank is gone
  await saveLeaderboard(database, {
    collectedOn: '2026-12-21',
    entries: [
      { clanId: purple.clanId, rank: 9, previousRank: null },
      { clanId: offBoard.clanId, rank: 1, previousRank: null },
    ],
  })

  await saveLeaderboard(database, {
    collectedOn: '2026-12-22',
    entries: [
      { clanId: purple.clanId, rank: 4, previousRank: 9 },
      { clanId: blue.clanId, rank: 12, previousRank: null },
    ],
  })
}, 20_000)

afterAll(async () => {
  await database?.drop()
}, 20_000)

describe('the tier and weekly rank of a clan', () => {
  test.each([
    [purple, { tier: 5, weekRank: 4 }],
    [blue, { tier: 4, weekRank: 12 }],
    [offBoard, { tier: 2, weekRank: null }],
  ])('come with its standing and with the clan of a member', async (guild, expected) => {
    const { clanId, playerId } = guild

    expect(await readClanStanding(database, clanId)).toMatchObject(expected)

    expect(await readPlayerClanMembership(database, playerId)).toEqual({
      clanId,
      clanName: `Guild ${clanId}`,
      ...expected,
    })
  })

  test('the ranked list has the tier of each clan', async () => {
    const { entries } = await readRankedClans(database, 1)

    expect(entries.map(({ clanId, tier }) => [clanId, tier])).toEqual([
      [purple.clanId, 5],
      [blue.clanId, 4],
      [offBoard.clanId, 2],
    ])
  })
})

import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { leaderboardFindCount } from '@brawltome/contracts'
import type { TestDatabase } from '@brawltome/foundation/testing'
import { createTestDatabase, silentLogger } from '@brawltome/foundation/testing'
import { playerModule } from '@brawltome/player'
import { queueModule } from '@brawltome/queue'
import { call } from '@orpc/server'
import { createRankingProcedures } from '../api/procedures'
import { rankingModule } from '../index'
import { hourMs, publishBoard } from './day-board-fixtures'

const newestScanAt = new Date('2026-12-20T12:00:00Z')
const renamedId = 4
const goneId = 99
const withoutProfileId = 7

let database: TestDatabase

type Board = { mode?: '1v1' | '2v2'; region?: 'EU' | 'BRZ' }

function find(text: string, { mode = '1v1', region = 'EU' }: Board = {}) {
  const { leaderboardFind } = createRankingProcedures({ database, logger: silentLogger })

  return call(leaderboardFind, { mode, region, text }, { context: { isInternalCaller: true } })
}

async function placesOf(text: string): Promise<number[]> {
  const rows = await find(text)

  return rows.map(({ standing }) => standing)
}

async function insertRankedName(brawlhallaId: number, name: string, seenAt: Date) {
  await database.sql`
    INSERT INTO players.ranked_profiles
      (brawlhalla_id, player_name, checked_at, last_success_at, region, rating, peak_rating, tier, wins, games)
    VALUES (${brawlhallaId}, ${name}, ${seenAt}, ${seenAt}, 'EU', 2000, 2100, 'Diamond', 1, 2)
  `
}

async function insertCareerName(brawlhallaId: number, name: string, seenAt: Date) {
  await database.sql`
    INSERT INTO players.career_profiles
      (brawlhalla_id, player_name, checked_at, last_success_at, xp, level, xp_percentage,
       games, wins, match_time, damage_bomb, damage_mine, damage_spikeball, damage_sidekick,
       snowball_hits, bomb_kos, mine_kos, spikeball_kos, sidekick_kos, snowball_kos)
    VALUES (${brawlhallaId}, ${name}, ${seenAt}, ${seenAt}, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0)
  `
}

async function insertSeenName(brawlhallaId: number, name: string) {
  await database.sql`
    INSERT INTO players.leaderboard_name_observations (brawlhalla_id, player_name, observed_at)
    VALUES (${brawlhallaId}, ${name}, ${newestScanAt})
  `
}

// the board lists everyone as "Player <id>", from 2,490 down in steps of ten
beforeAll(async () => {
  database = await createTestDatabase({
    label: 'leaderboard_find',
    modules: [queueModule, playerModule, rankingModule],
  })

  const listed = Array.from({ length: 20 }, (_, index) => ({ id: index + 1, rating: 2_490 - index * 10, wins: 10 }))

  await publishBoard(database, {
    scope: 'EU',
    windowAt: new Date(newestScanAt.getTime() - hourMs),
    listed: [{ id: goneId, rating: 2_900, wins: 10 }],
  })

  await publishBoard(database, { scope: 'EU', windowAt: newestScanAt, listed })

  await insertCareerName(renamedId, 'Iris', newestScanAt)
  await insertRankedName(renamedId, 'Dahlia', new Date(newestScanAt.getTime() - hourMs))
  await insertSeenName(renamedId, 'Tulip')
  await insertSeenName(withoutProfileId, 'yüz')

  await publishBoard(database, {
    scope: 'EU',
    windowAt: newestScanAt,
    mode: '2v2',
    listed: [
      { id: 1, teammateId: 2, rating: 2_400, wins: 10 },
      { id: 3, teammateId: renamedId, rating: 2_300, wins: 10 },
    ],
  })
}, 30_000)

afterAll(async () => {
  await database?.drop()
}, 20_000)

describe('finding a row on a board', () => {
  test('finds a player by part of the name the board lists, whatever the case', async () => {
    expect(await placesOf('LAYER 20')).toEqual([20])
  })

  test('finds a renamed player by the name the page shows, not by an older one', async () => {
    expect(await find('iri')).toEqual([
      {
        standing: 4,
        region: 'EU',
        rating: 2_460,
        identity: {
          type: 'one-vs-one-player',
          player: { brawlhallaId: renamedId, name: 'Iris', bestLegendNameKey: null },
        },
      },
    ])

    expect(await placesOf('dahlia')).toEqual([])
  })

  test('finds a player without a profile by the name last seen on a leaderboard', async () => {
    expect(await placesOf('yüz')).toEqual([withoutProfileId])
    expect(await placesOf('tulip')).toEqual([])
  })

  test('finds a team by either of its players', async () => {
    for (const text of ['Player 3', 'iris']) {
      expect(await find(text, { mode: '2v2' })).toMatchObject([
        { standing: 2, identity: { players: [{ name: 'Player 3' }, { name: 'Iris' }] } },
      ])
    }
  })

  test('refuses a character the database can not hold', () => {
    expect(find('a\0b')).rejects.toThrow('Input validation failed')
  })

  test('puts the row at a place before the names with that number', async () => {
    expect(await placesOf('2')).toEqual([2, 12, 20])
    expect(await placesOf('#20')).toEqual([20])
  })

  test('gives the first row at or below a rating', async () => {
    expect(await placesOf('2460')).toEqual([4])
    expect(await placesOf('2465')).toEqual([4])
    expect(await placesOf('3000')).toEqual([1])
    expect(await placesOf('1000')).toEqual([])
  })

  test('gives the best placed names when many match', async () => {
    expect(await placesOf('player')).toEqual(Array.from({ length: leaderboardFindCount }, (_, index) => index + 1))
  })

  test('reads the newest scan only, and finds nobody on a board without one', async () => {
    expect(await placesOf(`Player ${goneId}`)).toEqual([])
    expect(await find('player', { region: 'BRZ' })).toEqual([])
  })

  test('takes a wildcard as plain text', async () => {
    expect(await placesOf('%')).toEqual([])
    expect(await placesOf('_')).toEqual([])
  })
})

import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { apiKeysTestModules } from '@brawltome/api-keys/testing'
import type { Migration } from '@brawltome/foundation'
import { migratePostgres, orderMigrations } from '@brawltome/foundation/migrations'
import type { TestDatabase } from '@brawltome/foundation/testing'
import { createTestDatabase } from '@brawltome/foundation/testing'
import { playerModule } from '../index'
import { markPastValhallans } from '../migrations/0028-mark-past-valhallans'

const markOrdinal = playerModule.migrations.indexOf(markPastValhallans)

const playerBeforeTheMark = { ...playerModule, migrations: playerModule.migrations.slice(0, markOrdinal) }

const season40End = '2026-06-22T12:00:00Z'
const season42End = '2026-12-15T12:00:00Z'

let database: TestDatabase
let nextId = 1

type Reading = { at: string; rating: number; wins?: number; games?: number; isImported?: boolean }

async function addPlayer(profileRegion: string, readings: Reading[]): Promise<number> {
  const id = nextId

  nextId += 1

  await database.sql`
    INSERT INTO players.ranked_profiles
      (brawlhalla_id, player_name, checked_at, last_success_at, region, rating, peak_rating, tier, wins, games)
    VALUES (${id}, 'Player', now(), now(), ${profileRegion}, 2300, 2300, 'Diamond', 9, 22)
  `

  for (const { at, rating, wins = 100, games = 200, isImported = false } of readings) {
    const sourceOrder = isImported ? id : null

    await database.sql`
      INSERT INTO players.ranked_rating_history
        (brawlhalla_id, rating, peak_rating, tier, wins, games, recorded_at, history_source, legacy_source_key,
         source_order)
      VALUES
        (${id}, ${rating}, ${rating}, 'Diamond', ${wins}, ${games}, ${at},
         ${isImported ? 'v2-legacy' : 'v0-player-snapshot'}, ${isImported ? String(id) : null}, ${sourceOrder})
    `
  }

  return id
}

async function addLadderStanding(id: number, region: string, at: string) {
  await database.sql`
    INSERT INTO players.standing_history
      (observed_at, brawlhalla_id_one, brawlhalla_id_two, rating, peak_rating, wins, games, mode, region, tier)
    VALUES (${at}, ${id}, 0, 2600, 2600, 100, 200, '1v1', ${region}, 'Diamond')
  `
}

async function addObservation(id: number, region: string) {
  await database.sql`
    INSERT INTO players.leaderboard_ranked_observations
      (brawlhalla_id, region, rating, peak_rating, tier, wins, games, observed_at)
    VALUES (${id}, ${region}, 2300, 2300, 'Diamond', 9, 22, now())
  `
}

async function markValhallans() {
  const throughTheMark: readonly Migration[] = [
    ...apiKeysTestModules.flatMap((module): readonly Migration[] => module.migrations),
    ...playerModule.migrations.slice(0, markOrdinal + 1),
  ]

  await migratePostgres(database.connectionString, orderMigrations(throughTheMark))
}

async function tiersOf(id: number): Promise<string[]> {
  const rows = await database.sql<Array<{ tier: string }>>`
    SELECT tier FROM players.ranked_rating_history WHERE brawlhalla_id = ${id} ORDER BY recorded_at
  `

  return rows.map(({ tier }) => tier)
}

const players: Record<string, number> = {}

beforeAll(async () => {
  database = await createTestDatabase({
    label: 'player_past_valhallans',
    modules: [...apiKeysTestModules, playerBeforeTheMark],
  })

  players.onTheLine = await addPlayer('US-E', [
    { at: '2026-12-01T12:00:00Z', rating: 2700, games: 199 },
    { at: season42End, rating: 2504 },
    { at: '2026-12-16T14:00:00Z', rating: 2700 },
    { at: '2026-12-20T12:00:00Z', rating: 2700 },
  ])

  await addLadderStanding(players.onTheLine, 'US-E', '2026-12-20T12:00:00Z')

  players.seenAgain = await addPlayer('US-E', [
    { at: '2026-09-01T12:00:00Z', rating: 2561, isImported: true },
    { at: '2026-09-20T12:00:00Z', rating: 2561 },
  ])

  players.playedOnAtOnce = await addPlayer('US-E', [
    { at: '2026-09-23T03:00:00Z', rating: 2561 },
    { at: '2026-09-24T12:00:00Z', rating: 2300, wins: 10, games: 11 },
  ])

  players.underTheLine = await addPlayer('US-E', [{ at: season42End, rating: 2503 }])
  players.fewWins = await addPlayer('US-E', [{ at: season42End, rating: 2700, wins: 99 }])
  players.imported = await addPlayer('US-E', [{ at: season40End, rating: 2561, isImported: true }])
  players.underTheOlderLine = await addPlayer('US-E', [{ at: season40End, rating: 2560 }])

  players.onTheLadder = await addPlayer('US-E', [{ at: season42End, rating: 2600 }])
  await addLadderStanding(players.onTheLadder, 'US-E', season42End)

  players.withoutRegion = await addPlayer('', [{ at: season42End, rating: 2448 }])
  await addObservation(players.withoutRegion, 'EU')

  players.moved = await addPlayer('EU', [{ at: season42End, rating: 2448 }])
  await addObservation(players.moved, 'US-E')

  players.nowhere = await addPlayer('', [{ at: season42End, rating: 2900 }])

  await markValhallans()
}, 20_000)

afterAll(async () => {
  await database?.drop()
}, 20_000)

describe('players 0028 marks who ended a season as Valhallan', () => {
  test('on their last reading of it, also once they play the next one', async () => {
    expect(await tiersOf(players.onTheLine)).toEqual(['Diamond', 'Valhallan', 'Diamond', 'Diamond'])
  })

  test('and not on one of the next season’s first days', async () => {
    expect(await tiersOf(players.playedOnAtOnce)).toEqual(['Valhallan', 'Diamond'])
  })

  test('and on every other reading of that last game', async () => {
    expect(await tiersOf(players.seenAgain)).toEqual(['Valhallan', 'Valhallan'])
  })

  test('from the line of that season up, with 100 wins', async () => {
    expect(await tiersOf(players.underTheLine)).toEqual(['Diamond'])
    expect(await tiersOf(players.fewWins)).toEqual(['Diamond'])
    expect(await tiersOf(players.underTheOlderLine)).toEqual(['Diamond'])
  })

  test('also on an imported reading, which still can’t be changed after', async () => {
    expect(await tiersOf(players.imported)).toEqual(['Valhallan'])

    const change = database.sql`
      UPDATE players.ranked_rating_history SET tier = 'Diamond' WHERE brawlhalla_id = ${players.imported}
    `

    expect(change.execute()).rejects.toThrow('Imported V2 rating history is immutable')
  })

  test('unless the ladder of that season already says', async () => {
    expect(await tiersOf(players.onTheLadder)).toEqual(['Diamond'])
  })

  test('by the higher line where the profile and the ladder name different regions', async () => {
    expect(await tiersOf(players.withoutRegion)).toEqual(['Valhallan'])
    expect(await tiersOf(players.moved)).toEqual(['Diamond'])
    expect(await tiersOf(players.nowhere)).toEqual(['Diamond'])
  })
})

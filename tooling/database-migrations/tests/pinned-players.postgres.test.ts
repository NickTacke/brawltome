import { describe, expect, test } from 'bun:test'
import { createPostgresAccounts } from '@brawltome/accounts'
import { migratePostgres } from '@brawltome/foundation/migrations'
import { createTestDatabase, openTestClient } from '@brawltome/foundation/testing'
import postgres from 'postgres'
import { standaloneAccountsMigrations } from './fixtures/accounts-migrations'

// the migrations up to 0007, before 0008 consolidates saved and pinned players
const migrationsBeforeConsolidation = 7

// starts empty: the test applies part of the accounts migrations and seeds rows first
async function withDatabase(run: (databaseUrl: string) => Promise<void>) {
  const database = await createTestDatabase({ label: 'pinned_players', modules: [] })

  try {
    await run(database.connectionString)
  } finally {
    await database.drop()
  }
}

function pinnedIds(
  players: Awaited<ReturnType<ReturnType<typeof createPostgresAccounts>['accounts']['getPinnedPlayers']>>,
) {
  return players.map(({ brawlhallaId }) => brawlhallaId)
}

describe('Pinned Players PostgreSQL', () => {
  test('consolidates old saved rows with old pin order first and removes legacy tables', async () => {
    await withDatabase(async (databaseUrl) => {
      const accountId = '2f1b5ca7-0c73-4ac8-93ea-a22a663cb295'
      const legacyAccountId = '3f1b5ca7-0c73-4ac8-93ea-a22a663cb296'
      const seed = postgres(databaseUrl, { max: 1 })

      try {
        await migratePostgres(databaseUrl, standaloneAccountsMigrations.slice(0, migrationsBeforeConsolidation))

        await seed`
          INSERT INTO accounts.users (id) VALUES (${accountId}), (${legacyAccountId})
        `

        await seed`
          INSERT INTO accounts.saved_players (account_id, brawlhalla_id, position, saved_at)
          VALUES
            (${accountId}, 101, 0, '2026-08-01T01:00:00Z'),
            (${accountId}, 102, 1, '2026-08-02T01:00:00Z'),
            (${accountId}, 103, 2, '2026-08-03T01:00:00Z'),
            (${accountId}, 104, 3, '2026-08-04T01:00:00Z')
        `

        await seed`
          INSERT INTO accounts.saved_player_pins (account_id, brawlhalla_id, position, pinned_at)
          VALUES
            (${accountId}, 103, 0, '2026-09-03T03:00:00Z'),
            (${accountId}, 101, 1, '2026-09-01T03:00:00Z')
        `

        await seed`
          INSERT INTO accounts.saved_players (account_id, brawlhalla_id, position)
          SELECT ${legacyAccountId}, id, id - 1
          FROM generate_series(201, 221) AS players(id)
        `
      } finally {
        await seed.end()
      }

      const pendingCount = standaloneAccountsMigrations.length - migrationsBeforeConsolidation

      expect(await migratePostgres(databaseUrl, standaloneAccountsMigrations)).toBe(pendingCount)
      const runtimeDatabase = openTestClient(databaseUrl)
      const runtime = createPostgresAccounts(runtimeDatabase)
      const inspect = postgres(databaseUrl, { max: 1 })

      try {
        const migratedPlayers = await runtime.accounts.getPinnedPlayers(accountId)

        expect(pinnedIds(migratedPlayers)).toEqual([103, 101, 102, 104])

        expect(migratedPlayers.map(({ brawlhallaId, pinnedAt }) => [brawlhallaId, pinnedAt.toISOString()])).toEqual([
          [103, '2026-09-03T03:00:00.000Z'],
          [101, '2026-09-01T03:00:00.000Z'],
          [102, '2026-08-02T01:00:00.000Z'],
          [104, '2026-08-04T01:00:00.000Z'],
        ])

        const legacyIds = Array.from({ length: 21 }, (_, index) => index + 201)

        expect(pinnedIds(await runtime.accounts.getPinnedPlayers(legacyAccountId))).toEqual(legacyIds)

        await expect(runtime.accounts.pinPlayer(legacyAccountId, 222)).rejects.toThrow(
          'Pinned Players cannot exceed 20',
        )

        const reorderedLegacyIds = [...legacyIds].reverse()

        expect(pinnedIds(await runtime.accounts.reorderPinnedPlayers(legacyAccountId, reorderedLegacyIds))).toEqual(
          reorderedLegacyIds,
        )

        const [tables] = await inspect<Array<{ pinned: string | null; saved: string | null; pins: string | null }>>`
          SELECT
            to_regclass('accounts.pinned_players')::text AS pinned,
            to_regclass('accounts.saved_players')::text AS saved,
            to_regclass('accounts.saved_player_pins')::text AS pins
        `

        expect(tables).toEqual({ pinned: 'accounts.pinned_players', saved: null, pins: null })
      } finally {
        await runtimeDatabase.close()
        await inspect.end()
      }
    })
  }, 30_000)
})

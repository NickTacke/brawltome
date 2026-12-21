import { describe, expect, test } from 'bun:test'
import { randomUUID } from 'node:crypto'
import { migratePostgres } from '@brawltome/foundation/migrations'
import postgres from 'postgres'
import { standaloneAccountsMigrations } from './fixtures/accounts-migrations'

const connectionString = process.env.DATABASE_URL

// starts empty: the test seeds legacy V2 tables before the accounts migrations run
async function withDatabase(run: (databaseUrl: string) => Promise<void>) {
  const databaseName = `brawltome_primary_${process.pid}_${randomUUID().replaceAll('-', '')}`
  const adminUrl = new URL(connectionString as string)

  adminUrl.pathname = '/postgres'
  const databaseUrl = new URL(connectionString as string)

  databaseUrl.pathname = `/${databaseName}`
  const admin = postgres(adminUrl.toString(), { max: 1 })

  await admin.unsafe(`CREATE DATABASE "${databaseName}"`)
  try {
    await run(databaseUrl.toString())
  } finally {
    await admin.unsafe(`DROP DATABASE IF EXISTS "${databaseName}" WITH (FORCE)`)
    await admin.end()
  }
}

describe.skipIf(!connectionString)('Primary Player PostgreSQL', () => {
  test('migrates linked ownership and preserves non-successful legacy attempts', async () => {
    await withDatabase(async (databaseUrl) => {
      const sql = postgres(databaseUrl, { max: 1 })

      try {
        await sql.unsafe(`
          CREATE TABLE public."user" (
            id uuid PRIMARY KEY,
            created_at timestamp NOT NULL,
            updated_at timestamp NOT NULL
          );
          CREATE TABLE public.player_link (
            user_id uuid PRIMARY KEY REFERENCES public."user"(id),
            brawlhalla_id bigint,
            steam_id varchar(64) NOT NULL,
            linked_via varchar(16) NOT NULL DEFAULT 'steam',
            status varchar(16) NOT NULL,
            linked_at timestamp NOT NULL
          );
          INSERT INTO public."user" VALUES
            ('2f1b5ca7-0c73-4ac8-93ea-a22a663cb295', '2026-08-01', '2026-08-01'),
            ('d6bf157b-9c07-4ce3-9924-a053a28a59bb', '2026-08-02', '2026-08-02'),
            ('7802b6d1-c270-4672-8764-9ba242f94955', '2026-08-03', '2026-08-03'),
            ('b93eea0c-d546-4e85-b47b-6b91db98709d', '2026-08-04', '2026-08-04'),
            ('ba1fbb0e-04fa-49f8-9f2a-e85c7d88298f', '2026-08-05', '2026-08-05'),
            ('e72d7508-25e8-41b5-aee4-a67033fc9d8a', '2026-08-06', '2026-08-06');
          INSERT INTO public.player_link VALUES
            ('2f1b5ca7-0c73-4ac8-93ea-a22a663cb295', 42, 'steam-linked', 'steam', 'linked', '2026-08-05'),
            ('d6bf157b-9c07-4ce3-9924-a053a28a59bb', NULL, 'steam-pending', 'steam', 'pending', '2026-08-06'),
            ('7802b6d1-c270-4672-8764-9ba242f94955', NULL, 'steam-failed', 'steam', 'failed', '2026-08-07'),
            ('b93eea0c-d546-4e85-b47b-6b91db98709d', 42, 'steam-conflict', 'steam', 'conflict', '2026-08-08'),
            ('ba1fbb0e-04fa-49f8-9f2a-e85c7d88298f', 99, 'steam-duplicate-a', 'steam', 'linked', '2026-08-09'),
            ('e72d7508-25e8-41b5-aee4-a67033fc9d8a', 99, 'steam-duplicate-b', 'steam', 'linked', '2026-08-10');
        `)

        await migratePostgres(databaseUrl, standaloneAccountsMigrations)

        const ownership = await sql`SELECT account_id::text, brawlhalla_id::int FROM accounts.primary_players`

        const attempts = await sql`
          SELECT a.account_id::text, COALESCE(o.status, 'pending') AS status
          FROM accounts.primary_player_verification_attempts a
          LEFT JOIN accounts.primary_player_verification_outcomes o ON o.attempt_id = a.id
          ORDER BY a.started_at
        `

        expect(ownership.map(({ account_id, brawlhalla_id }) => ({ account_id, brawlhalla_id }))).toEqual([
          { account_id: '2f1b5ca7-0c73-4ac8-93ea-a22a663cb295', brawlhalla_id: 42 },
        ])

        expect(attempts.map(({ status }) => status)).toEqual([
          'verified',
          'pending',
          'failed',
          'conflict',
          'conflict',
          'conflict',
        ])
      } finally {
        await sql.end()
      }
    })
  })
})

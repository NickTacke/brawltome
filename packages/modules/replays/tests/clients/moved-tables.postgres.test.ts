import { afterEach, describe, expect, test } from 'bun:test'
import type { Sql, TransactionSql } from '@brawltome/foundation'
import type { TestDatabase } from '@brawltome/foundation/testing'
import { createTestDatabase } from '@brawltome/foundation/testing'
import { moveClientTables } from '../../migrations/0017-move-client-tables'
import { modulesBefore } from './modules-before'

const connectionString = process.env.DATABASE_URL

describe.skipIf(!connectionString)('moving the client tables into the replays schema', () => {
  let database: TestDatabase

  afterEach(async () => {
    await database?.drop()
  }, 20_000)

  async function makeClient(): Promise<string> {
    database = await createTestDatabase({ label: 'replays_moved_tables', modules: modulesBefore('replays/0017') })

    const [client] = await database.sql<Array<{ id: string }>>`
      INSERT INTO api_keys.clients (site_name, request_limit_per_window) VALUES ('site-a', 100) RETURNING id
    `

    return client?.id ?? ''
  }

  function migrate() {
    return database.sql.begin((transaction) => transaction.unsafe(moveClientTables.sql))
  }

  test('keeps every row, and the statements of the release before go on working', async () => {
    const clientId = await makeClient()
    const before = statementsOfTheReleaseBefore(database.sql, clientId)

    await before.setLimit(500)
    await before.countFile()
    await before.send('sha256:one', 'private')

    await migrate()

    // the same statements again, which the open connections have prepared against the tables as they were
    await before.setLimit(700)
    await before.countFile()
    await before.send('sha256:one', null)
    await before.send('sha256:two', null)
    await before.hide('sha256:two')

    expect(await database.sql`SELECT client_id, daily_parse_limit FROM replays.client_limits`).toMatchObject([
      { client_id: clientId, daily_parse_limit: 700 },
    ])

    expect(await database.sql`SELECT client_id, files FROM replays.client_daily_files`).toMatchObject([
      { client_id: clientId, files: 2 },
    ])

    expect(await database.sql`SELECT digest, visibility FROM replays.client_parses ORDER BY digest`).toMatchObject([
      { digest: 'sha256:one', visibility: 'private' },
      { digest: 'sha256:two', visibility: 'private' },
    ])

    expect(await before.readDigests()).toEqual(['sha256:one', 'sha256:two'])
  })

  test('an upload that runs while the tables move goes through, and so does the move', async () => {
    const clientId = await makeClient()
    let move: Promise<unknown> = Promise.resolve()

    await database.sql.begin(async (transaction) => {
      const before = statementsOfTheReleaseBefore(transaction, clientId)

      await before.readDigests()

      move = migrate()
      // long enough for the move to reach the lock this upload holds
      await Bun.sleep(300)

      await before.countFile()
      await before.send('sha256:during', null)
    })

    await move

    expect(await database.sql`SELECT digest FROM replays.client_parses`).toMatchObject([{ digest: 'sha256:during' }])
    expect(await database.sql`SELECT files FROM replays.client_daily_files`).toMatchObject([{ files: 1 }])
  })

  test('deleting a client still deletes what it sent', async () => {
    const clientId = await makeClient()

    await statementsOfTheReleaseBefore(database.sql, clientId).send('sha256:one', null)
    await migrate()
    await database.sql`DELETE FROM api_keys.clients WHERE id = ${clientId}`

    expect(await database.sql`SELECT id FROM replays.client_parses`).toHaveLength(0)
  })

  test('changes nothing while the old table has a key that was never copied', async () => {
    await makeClient()

    await database.sql`
      INSERT INTO replay_api.clients (name, key_hash, key_prefix, daily_parse_limit)
      VALUES ('site-b', ${'b'.repeat(64)}, 'bt_bbbbb', 500)
    `

    const error = await migrate().catch((error: unknown) => error)

    expect(String(error)).toContain('replay_api.clients has a key that api_keys.keys does not')
    expect(await database.sql`SELECT name FROM replay_api.clients`).toHaveLength(1)
    expect(await database.sql`SELECT id FROM replay_api.parses`).toHaveLength(0)
  })
})

// word for word what db/clients sent before this migration, as far as it differs by table and kind
function statementsOfTheReleaseBefore(sql: Sql | TransactionSql, clientId: string) {
  return {
    setLimit: (limit: number) => sql`
      INSERT INTO replay_api.client_limits (client_id, daily_parse_limit, is_public)
      VALUES (${clientId}, ${limit}, false)
      ON CONFLICT (client_id) DO UPDATE
      SET daily_parse_limit = EXCLUDED.daily_parse_limit, is_public = EXCLUDED.is_public
    `,
    countFile: () => sql`
      INSERT INTO replay_api.daily_files AS daily (client_id, day, files)
      VALUES (${clientId}, (now() AT TIME ZONE 'UTC')::date, 1)
      ON CONFLICT (client_id, day) DO UPDATE SET files = daily.files + 1
    `,
    send: (digest: string, visibility: string | null) => sql`
      INSERT INTO replay_api.parses AS parse (client_id, digest, visibility, requested_at)
      VALUES (${clientId}, ${digest}, coalesce(${visibility}, 'public'), now())
      ON CONFLICT (client_id, digest) DO UPDATE SET requested_at = EXCLUDED.requested_at,
        visibility = coalesce(${visibility}, parse.visibility)
      RETURNING id, digest, visibility
    `,
    hide: (digest: string) => sql`
      UPDATE replay_api.parses SET visibility = 'private' WHERE digest = ${digest} AND client_id = ${clientId}
      RETURNING id, digest, visibility
    `,
    readDigests: async () => {
      const parses = await sql<Array<{ digest: string }>>`
        SELECT digest FROM replay_api.parses WHERE client_id = ${clientId} ORDER BY digest
      `

      return parses.map(({ digest }) => digest)
    },
  }
}

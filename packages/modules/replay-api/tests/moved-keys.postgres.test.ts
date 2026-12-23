import { afterEach, describe, expect, test } from 'bun:test'
import { createHash, randomUUID } from 'node:crypto'
import { authenticateKey, createSiteKey } from '@brawltome/api-keys'
import type { TestDatabase } from '@brawltome/foundation/testing'
import { createTestDatabase } from '@brawltome/foundation/testing'
import { readClientLimits } from '../client-limits'
import { handOverParses } from '../migrations/0006-hand-over-parses'
import { moveKeys } from '../migrations/0007-move-keys'
import { findParse } from '../parses'
import { modulesBefore } from './own-tables'

type OldKey = { id: string; key: string }

type OldKeyOptions = {
  status?: 'active' | 'revoked'
  dailyParseLimit?: number
  requestLimitPerWindow?: number
  isPublic?: boolean
}

const connectionString = process.env.DATABASE_URL

// both migrations ran on live keys, so each runs here on rows as the release before it left them
describe.skipIf(!connectionString)('replay-api keys from before', () => {
  let database: TestDatabase

  afterEach(async () => {
    await database?.drop()
  }, 20_000)

  async function databaseBefore(identity: string): Promise<void> {
    database = await createTestDatabase({ label: 'replay_api_moved_keys', modules: modulesBefore(identity) })
  }

  async function makeOldKey(site: string, options: OldKeyOptions = {}): Promise<OldKey> {
    const key = `bt_${randomUUID().replaceAll('-', '')}`
    const keyHash = createHash('sha256').update(key).digest('hex')

    const [row] = await database.sql<Array<{ id: string }>>`
      INSERT INTO replay_api.clients (name, key_hash, key_prefix, status, daily_parse_limit, request_limit_per_window,
        is_public)
      VALUES (${site}, ${keyHash}, ${key.slice(0, 8)}, ${options.status ?? 'active'}, ${options.dailyParseLimit ?? 500},
        ${options.requestLimitPerWindow ?? 100}, ${options.isPublic ?? false})
      RETURNING id
    `

    return { id: row?.id ?? '', key }
  }

  async function sendWith(client: OldKey, digest: string): Promise<string> {
    const [parse] = await database.sql<Array<{ id: string }>>`
      INSERT INTO replay_api.parses (client_id, digest) VALUES (${client.id}, ${digest}) RETURNING id
    `

    return parse?.id ?? ''
  }

  function migrate(sql: string) {
    return database.sql.begin((transaction) => transaction.unsafe(sql))
  }

  test('parses of replaced keys go to the live one, one parse a file', async () => {
    await databaseBefore('replay-api/0006')

    const older = await makeOldKey('site-a', { status: 'revoked' })
    const old = await makeOldKey('site-a', { status: 'revoked' })
    const live = await makeOldKey('site-a')
    const other = await makeOldKey('site-b')

    const kept = new Map([
      [await sendWith(older, 'sha256:one'), live.id],
      [await sendWith(live, 'sha256:two'), live.id],
      [await sendWith(other, 'sha256:one'), other.id],
    ])

    // each sent before by a key that is gone
    await sendWith(older, 'sha256:two')
    await sendWith(old, 'sha256:two')
    await migrate(handOverParses.sql)

    const parses = await database.sql<Array<{ id: string; clientId: string }>>`
      SELECT id, client_id AS "clientId" FROM replay_api.parses
    `

    expect(new Map(parses.map(({ id, clientId }) => [id, clientId]))).toEqual(kept)
  })

  test('parses of a site without a live key go to its last one', async () => {
    await databaseBefore('replay-api/0006')

    const older = await makeOldKey('site-a', { status: 'revoked' })
    const last = await makeOldKey('site-a', { status: 'revoked' })

    await sendWith(older, 'sha256:aa')

    const parse = await sendWith(last, 'sha256:aa')

    await migrate(handOverParses.sql)

    expect(await database.sql`SELECT id, client_id FROM replay_api.parses`).toMatchObject([
      { id: parse, client_id: last.id },
    ])
  })

  test('live keys go on working with their ids, limits and parses', async () => {
    await databaseBefore('replay-api/0007')

    const invited = await makeOldKey('site-a', { dailyParseLimit: 3000, requestLimitPerWindow: 450 })
    const open = await makeOldKey('site-b', { dailyParseLimit: 100, isPublic: true })
    const parse = await sendWith(invited, 'sha256:aa')

    await migrate(moveKeys.sql)

    expect(await authenticateKey(database.sql, invited.key)).toMatchObject({
      status: 'active',
      client: { id: invited.id, requestLimitPerWindow: 450 },
    })

    expect(await authenticateKey(database.sql, open.key)).toMatchObject({
      status: 'active',
      client: { id: open.id, requestLimitPerWindow: 100 },
    })

    expect(await readClientLimits(database.sql, invited.id)).toEqual({ dailyParseLimit: 3000, isPublic: false })
    expect(await readClientLimits(database.sql, open.id)).toEqual({ dailyParseLimit: 100, isPublic: true })
    expect(await findParse(database.sql, invited.id, parse)).toMatchObject({ id: parse, digest: 'sha256:aa' })
  })

  test("a site's replaced keys stay revoked, and its next key reads what it sent", async () => {
    await databaseBefore('replay-api/0007')

    const replaced = await makeOldKey('site-a', { status: 'revoked' })
    const live = await makeOldKey('site-a')
    const last = await makeOldKey('site-b', { status: 'revoked' })
    const parse = await sendWith(last, 'sha256:aa')

    await migrate(moveKeys.sql)

    expect(await authenticateKey(database.sql, replaced.key)).toEqual({ status: 'revoked' })
    expect(await authenticateKey(database.sql, live.key)).toMatchObject({ status: 'active', client: { id: live.id } })
    expect(await authenticateKey(database.sql, last.key)).toEqual({ status: 'revoked' })

    const next = await database.sql.begin((transaction) =>
      createSiteKey(transaction, { site: 'site-b', requestLimitPerWindow: 100 }),
    )

    expect(await findParse(database.sql, next.clientId, parse)).toMatchObject({ id: parse })
  })

  // the release still serving during the deploy records parses for keys it reads from the old table
  test('the release before can still take files from a live key', async () => {
    await databaseBefore('replay-api/0007')

    const live = await makeOldKey('site-a')

    await migrate(moveKeys.sql)

    const parse = await sendWith(live, 'sha256:aa')

    expect(await findParse(database.sql, live.id, parse)).toMatchObject({ id: parse })
    expect(await database.sql`SELECT id FROM replay_api.clients WHERE status = 'active'`).toHaveLength(1)
  })
})

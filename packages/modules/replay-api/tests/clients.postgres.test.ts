import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from 'bun:test'
import { mkdtemp, readFile, rm, stat } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { ReplayVisibility } from '@brawltome/contracts'
import type { TestDatabase } from '@brawltome/foundation/testing'
import { createTestDatabase } from '@brawltome/foundation/testing'
import { ClientCommandError, runClientCommand } from '../cli'
import { authenticateClient, ClientNameTakenError, createClient } from '../clients'
import { generateApiKey, hashApiKey, keyPrefixOf } from '../keys'
import {
  DEFAULT_DAILY_PARSE_LIMIT,
  DEFAULT_PUBLIC_DAILY_PARSE_LIMIT,
  DEFAULT_REQUEST_LIMIT_PER_WINDOW,
} from '../limits'
import { handOverParses } from '../migrations/0006-hand-over-parses'
import { findParse, recordParse } from '../parses'
import { replayApiTablesOnly } from './own-tables'

const connectionString = process.env.DATABASE_URL

describe.skipIf(!connectionString)('replay-api clients', () => {
  let database: TestDatabase
  let keyFolder: string
  let printed: string[]

  beforeAll(async () => {
    database = await createTestDatabase({ label: 'replay_api_clients', modules: [replayApiTablesOnly] })
  }, 20_000)

  afterAll(async () => {
    await database?.drop()
  }, 20_000)

  beforeEach(async () => {
    await database.sql`TRUNCATE replay_api.parses, replay_api.clients`
    keyFolder = await mkdtemp(join(tmpdir(), 'replay-api-keys-'))
    printed = []
  })

  afterEach(async () => {
    await rm(keyFolder, { recursive: true, force: true })
  })

  function run(...args: string[]) {
    return runClientCommand(args, { sql: database.sql, keyFolder, print: (line) => printed.push(line) })
  }

  test('a key authenticates its client, and a revoked one no longer does', async () => {
    const { client, key } = await createClient(database.sql, {
      name: 'site-a',
      dailyParseLimit: 500,
      requestLimitPerWindow: 100,
    })

    expect(await authenticateClient(database.sql, key)).toEqual({ status: 'active', client })

    await run('revoke', '--name', 'site-a')

    expect(await authenticateClient(database.sql, key)).toEqual({ status: 'revoked' })
  })

  test('a malformed key or one never made is unknown', async () => {
    expect(await authenticateClient(database.sql, undefined)).toEqual({ status: 'unknown' })
    expect(await authenticateClient(database.sql, 'bt_0123456789abcdefghijABCDEFGHIJxy')).toEqual({ status: 'unknown' })
  })

  test('only the hash of a key is stored', async () => {
    const { key } = await createClient(database.sql, {
      name: 'site-a',
      dailyParseLimit: 500,
      requestLimitPerWindow: 100,
    })

    const rows = await database.sql`SELECT * FROM replay_api.clients`

    expect(JSON.stringify(rows)).not.toContain(key.slice(3))
  })

  test('a public key is made with its own daily limit, and authenticates as public', async () => {
    await run('create', '--name', 'site-a', '--public')
    await run('create', '--name', 'site-b')

    const keyOf = (name: string) => readFile(join(keyFolder, `${name}.key`), 'utf8')

    expect(await authenticateClient(database.sql, await keyOf('site-a'))).toMatchObject({
      client: { isPublic: true, dailyParseLimit: DEFAULT_PUBLIC_DAILY_PARSE_LIMIT },
    })

    expect(await authenticateClient(database.sql, await keyOf('site-b'))).toMatchObject({
      client: { isPublic: false, dailyParseLimit: DEFAULT_DAILY_PARSE_LIMIT },
    })
  })

  test('a site has one live key at a time, and a new one once the old is revoked', async () => {
    await createClient(database.sql, { name: 'site-a', dailyParseLimit: 500, requestLimitPerWindow: 100 })

    await expect(
      createClient(database.sql, { name: 'site-a', dailyParseLimit: 500, requestLimitPerWindow: 100 }),
    ).rejects.toBeInstanceOf(ClientNameTakenError)

    await run('revoke', '--name', 'site-a')

    const { key } = await createClient(database.sql, {
      name: 'site-a',
      dailyParseLimit: 100,
      requestLimitPerWindow: 20,
    })

    expect(await authenticateClient(database.sql, key)).toMatchObject({
      client: { dailyParseLimit: 100, requestLimitPerWindow: 20 },
    })
  })

  async function makeKey(name: string): Promise<string> {
    return (await createClient(database.sql, { name, dailyParseLimit: 500, requestLimitPerWindow: 100 })).client.id
  }

  function send(clientId: string, digest: string, visibility?: ReplayVisibility) {
    return database.sql.begin((transaction) => recordParse(transaction, clientId, digest, visibility))
  }

  test("a site's new key takes over what its old ones sent, and nothing of another site", async () => {
    const parse = await send(await makeKey('site-a'), 'sha256:aa', 'private')
    const other = await send(await makeKey('site-b'), 'sha256:aa')

    await run('revoke', '--name', 'site-b')
    await run('revoke', '--name', 'site-a')
    await makeKey('site-a')
    await run('revoke', '--name', 'site-a')

    const newKey = await makeKey('site-a')

    expect(await findParse(database.sql, newKey, parse.id)).toEqual(parse)
    expect(await findParse(database.sql, newKey, other.id)).toBeNull()
    expect((await send(newKey, 'sha256:aa')).id).toBe(parse.id)
  })

  test('the migration hands over what keys replaced before had sent, one parse a file', async () => {
    const older = await makeKey('site-a')

    await run('revoke', '--name', 'site-a')

    const old = await makeKey('site-a')

    await run('revoke', '--name', 'site-a')

    const live = await makeKey('site-a')
    const other = await makeKey('site-b')
    const kept = [await send(older, 'sha256:one'), await send(live, 'sha256:two'), await send(other, 'sha256:one')]

    // each sent before by a key that is gone
    await send(older, 'sha256:two')
    await send(old, 'sha256:two')
    await database.sql.begin((transaction) => transaction.unsafe(handOverParses.sql))

    const parses = await database.sql<Array<{ id: string; clientId: string }>>`
      SELECT id, client_id AS "clientId" FROM replay_api.parses
    `

    const holders = new Map(parses.map(({ id, clientId }) => [id, clientId]))

    expect(holders).toEqual(new Map(kept.map(({ id }, index) => [id, index === 2 ? other : live])))
  })

  test('the migration leaves a site without a live key one parse a file, so its next key can take them', async () => {
    const older = await makeKey('site-a')

    await run('revoke', '--name', 'site-a')

    const old = await makeKey('site-a')

    await send(older, 'sha256:aa')

    const parse = await send(old, 'sha256:aa')

    await run('revoke', '--name', 'site-a')
    await database.sql.begin((transaction) => transaction.unsafe(handOverParses.sql))

    expect(await findParse(database.sql, await makeKey('site-a'), parse.id)).toEqual(parse)
  })

  test('the command writes the key to a file only its owner reads, and prints the path, not the key', async () => {
    await run('create', '--name', 'site-a', '--daily-limit', '500')

    const path = join(keyFolder, 'site-a.key')
    const key = await readFile(path, 'utf8')

    expect((await stat(path)).mode & 0o777).toBe(0o600)
    expect(await authenticateClient(database.sql, key)).toMatchObject({ status: 'active', client: { name: 'site-a' } })
    expect(printed.join('\n')).toContain(path)
    expect(printed.join('\n')).not.toContain(key)
  })

  test('the command makes no key it cannot write down, and leaves no file for a key it could not make', async () => {
    await run('create', '--name', 'site-a', '--daily-limit', '500')

    await expect(run('create', '--name', 'site-a', '--daily-limit', '500')).rejects.toBeInstanceOf(ClientCommandError)

    await rm(join(keyFolder, 'site-a.key'))

    await expect(run('create', '--name', 'site-a', '--daily-limit', '500')).rejects.toBeInstanceOf(ClientNameTakenError)

    await expect(stat(join(keyFolder, 'site-a.key'))).rejects.toThrow()

    const [row] = await database.sql<Array<{ count: number }>>`SELECT count(*)::int AS count FROM replay_api.clients`

    expect(row?.count).toBe(1)
  })

  test('the command refuses a bad name or limit, and revoking a site without a key', async () => {
    await expect(run('create', '--name', 'Site A', '--daily-limit', '500')).rejects.toBeInstanceOf(ClientCommandError)
    await expect(run('create', '--name', 'site-a', '--daily-limit', '0')).rejects.toBeInstanceOf(ClientCommandError)
    await expect(run('create', '--name', 'site-a', '--request-limit', '2.5')).rejects.toBeInstanceOf(ClientCommandError)
    await expect(run('revoke', '--name', 'site-a')).rejects.toBeInstanceOf(ClientCommandError)
    await expect(run('rotate')).rejects.toBeInstanceOf(ClientCommandError)
  })

  test('a key without limits on the command line gets the defaults', async () => {
    await run('create', '--name', 'site-a')

    const key = await readFile(join(keyFolder, 'site-a.key'), 'utf8')

    expect(await authenticateClient(database.sql, key)).toMatchObject({
      client: {
        dailyParseLimit: DEFAULT_DAILY_PARSE_LIMIT,
        requestLimitPerWindow: DEFAULT_REQUEST_LIMIT_PER_WINDOW,
      },
    })
  })

  // what the migration leaves a key made before keys carried their own budget: a row naming no request limit
  test('a key whose row names no request limit keeps the budget every key used to share', async () => {
    const key = generateApiKey()

    await database.sql`
      INSERT INTO replay_api.clients (name, key_hash, key_prefix, daily_parse_limit)
      VALUES ('site-old', ${hashApiKey(key)}, ${keyPrefixOf(key)}, 500)
    `

    expect(await authenticateClient(database.sql, key)).toMatchObject({
      client: { requestLimitPerWindow: DEFAULT_REQUEST_LIMIT_PER_WINDOW },
    })
  })

  test('set-limits changes the limits the key is then authenticated with', async () => {
    await run('create', '--name', 'site-a', '--daily-limit', '500', '--request-limit', '100')

    const key = await readFile(join(keyFolder, 'site-a.key'), 'utf8')

    await run('set-limits', '--name', 'site-a', '--request-limit', '400')

    expect(await authenticateClient(database.sql, key)).toMatchObject({
      client: { dailyParseLimit: 500, requestLimitPerWindow: 400 },
    })

    await run('set-limits', '--name', 'site-a', '--daily-limit', '2000')

    expect(await authenticateClient(database.sql, key)).toMatchObject({
      client: { dailyParseLimit: 2000, requestLimitPerWindow: 400 },
    })
  })

  test('set-limits refuses a site without a live key, and a call that names no limit', async () => {
    await run('create', '--name', 'site-a', '--daily-limit', '500')

    await expect(run('set-limits', '--name', 'site-a')).rejects.toBeInstanceOf(ClientCommandError)

    await expect(run('set-limits', '--name', 'site-b', '--daily-limit', '10')).rejects.toBeInstanceOf(
      ClientCommandError,
    )

    await run('revoke', '--name', 'site-a')

    await expect(run('set-limits', '--name', 'site-a', '--daily-limit', '10')).rejects.toBeInstanceOf(
      ClientCommandError,
    )
  })

  test('the command lists clients without their keys', async () => {
    const { key } = await createClient(database.sql, {
      name: 'site-a',
      dailyParseLimit: 500,
      requestLimitPerWindow: 100,
    })

    await run('list')

    expect(printed).toEqual([
      expect.stringMatching(
        /^site-a {2}bt_\w{5} {2}active {2}invited {2}500 parses\/day {2}100 requests\/window {2}since \d{4}-\d{2}-\d{2}$/,
      ),
    ])

    expect(printed.join('\n')).not.toContain(key)
  })
})

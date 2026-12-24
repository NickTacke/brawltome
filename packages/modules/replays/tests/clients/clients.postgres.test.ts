import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from 'bun:test'
import { mkdtemp, readFile, rm, stat } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { ApiClient } from '@brawltome/api-keys'
import { authenticateKey, DEFAULT_REQUEST_LIMIT_PER_WINDOW, SiteHasKeyError } from '@brawltome/api-keys'
import type { TestDatabase } from '@brawltome/foundation/testing'
import { createTestDatabase } from '@brawltome/foundation/testing'
import { ClientCommandError, runClientCommand } from '../../client-keys-cli'
import type { ReplayClient } from '../../db/clients/limits'
import { readClientLimits } from '../../db/clients/limits'
import { findParse, recordParse } from '../../db/clients/parses'
import { DEFAULT_DAILY_PARSE_LIMIT, DEFAULT_PUBLIC_DAILY_PARSE_LIMIT } from '../../domain/client-limits'
import { replaysTestModules } from '../testing'

const connectionString = process.env.DATABASE_URL

describe.skipIf(!connectionString)('replay api keys of invited sites', () => {
  let database: TestDatabase
  let keyFolder: string
  let printed: string[]

  beforeAll(async () => {
    database = await createTestDatabase({ label: 'replays_clients', modules: replaysTestModules })
  }, 20_000)

  afterAll(async () => {
    await database?.drop()
  }, 20_000)

  beforeEach(async () => {
    await database.sql`TRUNCATE replays.client_parses, replays.client_daily_files, replays.client_limits, api_keys.keys, api_keys.clients`
    keyFolder = await mkdtemp(join(tmpdir(), 'replay-api-keys-'))
    printed = []
  })

  afterEach(async () => {
    await rm(keyFolder, { recursive: true, force: true })
  })

  function run(...args: string[]) {
    return runClientCommand(args, { sql: database.sql, keyFolder, print: (line) => printed.push(line) })
  }

  async function keyOf(site: string): Promise<string> {
    return readFile(join(keyFolder, `${site}.key`), 'utf8')
  }

  async function authenticate(key: string): Promise<ApiClient> {
    const authentication = await authenticateKey(database.sql, key)

    if (authentication.status !== 'active') {
      throw new Error(`expected a live key, got ${authentication.status}`)
    }

    return authentication.client
  }

  async function clientOf(site: string): Promise<ReplayClient> {
    const client = await authenticate(await keyOf(site))

    return { ...client, ...(await readClientLimits(database.sql, client.id)) }
  }

  // the command doesn't write over the file of an earlier key
  async function replaceKey(site: string, ...options: string[]): Promise<void> {
    await run('revoke', '--name', site)
    await rm(join(keyFolder, `${site}.key`))
    await run('create', '--name', site, ...options)
  }

  test('a client without limits of its own is public', async () => {
    expect(await readClientLimits(database.sql, crypto.randomUUID())).toEqual({
      dailyParseLimit: DEFAULT_PUBLIC_DAILY_PARSE_LIMIT,
      isPublic: true,
    })
  })

  test('a revoked key no longer authenticates', async () => {
    await run('create', '--name', 'site-a')
    await run('revoke', '--name', 'site-a')

    expect(await authenticateKey(database.sql, await keyOf('site-a'))).toEqual({ status: 'revoked' })
  })

  test('a public key is made with its own daily limit, and authenticates as public', async () => {
    await run('create', '--name', 'site-a', '--public')
    await run('create', '--name', 'site-b')

    expect(await clientOf('site-a')).toMatchObject({
      isPublic: true,
      dailyParseLimit: DEFAULT_PUBLIC_DAILY_PARSE_LIMIT,
    })

    expect(await clientOf('site-b')).toMatchObject({ isPublic: false, dailyParseLimit: DEFAULT_DAILY_PARSE_LIMIT })
  })

  test("a site's new key has the limits it was made with, and reads what the old one sent", async () => {
    await run('create', '--name', 'site-a')
    await run('create', '--name', 'site-b')

    const { id } = await clientOf('site-a')
    const parse = await database.sql.begin((transaction) => recordParse(transaction, id, 'sha256:aa', 'private'))

    await replaceKey('site-a', '--daily-limit', '100', '--request-limit', '20')

    const client = await clientOf('site-a')

    expect(client).toMatchObject({ dailyParseLimit: 100, requestLimitPerWindow: 20 })
    expect(await findParse(database.sql, client.id, parse.id)).toEqual(parse)
    expect(await findParse(database.sql, (await clientOf('site-b')).id, parse.id)).toBeNull()
  })

  test('the command writes the key to a file only its owner reads, and prints the path, not the key', async () => {
    await run('create', '--name', 'site-a', '--daily-limit', '500')

    const path = join(keyFolder, 'site-a.key')
    const key = await readFile(path, 'utf8')

    expect((await stat(path)).mode & 0o777).toBe(0o600)
    expect(await authenticateKey(database.sql, key)).toMatchObject({ status: 'active' })
    expect(printed.join('\n')).toContain(path)
    expect(printed.join('\n')).not.toContain(key)
  })

  test('the command makes no key it cannot write down, and leaves no file for a key it could not make', async () => {
    await run('create', '--name', 'site-a', '--daily-limit', '500')

    await expect(run('create', '--name', 'site-a', '--daily-limit', '500')).rejects.toBeInstanceOf(ClientCommandError)

    await rm(join(keyFolder, 'site-a.key'))

    await expect(run('create', '--name', 'site-a', '--daily-limit', '500')).rejects.toBeInstanceOf(SiteHasKeyError)

    await expect(stat(join(keyFolder, 'site-a.key'))).rejects.toThrow()

    const [row] = await database.sql<Array<{ count: number }>>`SELECT count(*)::int AS count FROM api_keys.clients`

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

    expect(await clientOf('site-a')).toMatchObject({
      dailyParseLimit: DEFAULT_DAILY_PARSE_LIMIT,
      requestLimitPerWindow: DEFAULT_REQUEST_LIMIT_PER_WINDOW,
    })
  })

  test('set-limits changes the limits it names, and leaves the client public or not', async () => {
    await run('create', '--name', 'site-a', '--public', '--daily-limit', '500', '--request-limit', '100')
    await run('set-limits', '--name', 'site-a', '--request-limit', '400')

    expect(await clientOf('site-a')).toMatchObject({
      dailyParseLimit: 500,
      requestLimitPerWindow: 400,
      isPublic: true,
    })

    await run('set-limits', '--name', 'site-a', '--daily-limit', '2000')

    expect(await clientOf('site-a')).toMatchObject({
      dailyParseLimit: 2000,
      requestLimitPerWindow: 400,
      isPublic: true,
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
    await run('create', '--name', 'site-a', '--daily-limit', '500')
    printed = []

    await run('list')

    expect(printed).toEqual([
      expect.stringMatching(
        /^site-a {2}bt_\w{5} {2}active {2}invited {2}500 parses\/day {2}100 requests\/window {2}since \d{4}-\d{2}-\d{2}$/,
      ),
    ])

    expect(printed.join('\n')).not.toContain(await keyOf('site-a'))
  })
})

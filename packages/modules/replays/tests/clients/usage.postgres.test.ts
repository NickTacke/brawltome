import { afterEach, describe, expect, test } from 'bun:test'
import { createSiteKey } from '@brawltome/api-keys'
import type { TestDatabase } from '@brawltome/foundation/testing'
import { createTestDatabase } from '@brawltome/foundation/testing'
import { setClientLimits } from '../../db/clients/limits'
import { recordParse } from '../../db/clients/parses'
import { readReplayUsage } from '../../db/clients/usage'
import { moveClientTables } from '../../migrations/0017-move-client-tables'
import { addDailyFiles } from '../../migrations/replay-api/0008-add-daily-files'
import { replaysTestModules } from '../testing'
import { modulesBefore } from './modules-before'

const connectionString = process.env.DATABASE_URL

describe.skipIf(!connectionString)('what a client sent each day', () => {
  let database: TestDatabase

  afterEach(async () => {
    await database?.drop()
  }, 20_000)

  async function makeClient(site: string): Promise<string> {
    const { clientId } = await database.sql.begin((transaction) =>
      createSiteKey(transaction, { site, requestLimitPerWindow: 100 }),
    )

    return clientId
  }

  function send(clientId: string, digest: string) {
    return database.sql.begin((transaction) => recordParse(transaction, clientId, digest))
  }

  // moves everything sent so far back
  async function daysPass(days: number): Promise<void> {
    await database.sql`UPDATE replays.client_parses SET requested_at = requested_at - make_interval(days => ${days})`
    await database.sql`UPDATE replays.client_daily_files SET day = day - ${days}::integer`
  }

  async function readUsed(clientId: string): Promise<number[]> {
    return (await readReplayUsage(database.sql, clientId)).recentDays.map(({ used }) => used)
  }

  test('counts a file once a day, and keeps the day it was sent before', async () => {
    database = await createTestDatabase({ label: 'replays_usage', modules: replaysTestModules })

    const client = await makeClient('site-a')
    const other = await makeClient('site-b')

    await send(client, 'sha256:one')
    await send(client, 'sha256:two')
    await send(client, 'sha256:two')
    await daysPass(1)
    await send(client, 'sha256:two')
    await send(other, 'sha256:two')

    expect(await readUsed(client)).toEqual([...Array.from({ length: 28 }, () => 0), 2, 1])
    expect((await readUsed(other)).at(-1)).toBe(1)
  })

  test('keeps 30 days', async () => {
    database = await createTestDatabase({ label: 'replays_usage', modules: replaysTestModules })

    const client = await makeClient('site-a')

    await send(client, 'sha256:gone')
    await daysPass(1)
    await send(client, 'sha256:oldest')
    await daysPass(29)
    await send(client, 'sha256:today')

    expect(await readUsed(client)).toEqual([1, ...Array.from({ length: 28 }, () => 0), 1])
    expect(await database.sql`SELECT day FROM replays.client_daily_files`).toHaveLength(2)
  })

  test("has the client's own daily limit", async () => {
    database = await createTestDatabase({ label: 'replays_usage', modules: replaysTestModules })

    const client = await makeClient('site-a')

    await database.sql.begin((transaction) =>
      setClientLimits(transaction, client, { dailyParseLimit: 3000, isPublic: false }),
    )

    expect((await readReplayUsage(database.sql, client)).dailyLimit).toBe(3000)
  })

  test('starts from the files sent before the days were counted', async () => {
    database = await createTestDatabase({ label: 'replays_usage', modules: modulesBefore('replay-api/0008') })

    const client = await makeClient('site-a')

    await database.sql`
      INSERT INTO replay_api.parses (client_id, digest, requested_at)
      SELECT ${client}, 'sha256:' || back, now() - make_interval(days => back) FROM unnest(ARRAY[0, 29, 30, 31]) AS back
    `

    await database.sql.begin((transaction) => transaction.unsafe(addDailyFiles.sql + moveClientTables.sql))

    expect(await readUsed(client)).toEqual([1, ...Array.from({ length: 28 }, () => 0), 1])
    expect(await database.sql`SELECT day FROM replays.client_daily_files`).toHaveLength(2)
  })
})

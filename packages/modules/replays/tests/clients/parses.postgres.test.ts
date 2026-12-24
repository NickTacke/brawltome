import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'bun:test'
import { createSiteKey } from '@brawltome/api-keys'
import type { ReplayVisibility } from '@brawltome/contracts'
import type { TestDatabase } from '@brawltome/foundation/testing'
import { createTestDatabase } from '@brawltome/foundation/testing'
import { setClientLimits } from '../../db/clients/limits'
import { countPublicParsesToday, findParse, isSentToday, readParseCounts, recordParse } from '../../db/clients/parses'
import { replaysTestModules } from '../testing'

const connectionString = process.env.DATABASE_URL

describe.skipIf(!connectionString)('replay api parses', () => {
  let database: TestDatabase
  let siteA: string
  let siteB: string

  beforeAll(async () => {
    database = await createTestDatabase({ label: 'replays_parses', modules: replaysTestModules })
  }, 20_000)

  afterAll(async () => {
    await database?.drop()
  }, 20_000)

  beforeEach(async () => {
    await database.sql`TRUNCATE replays.client_parses, replays.client_daily_files, replays.client_limits, api_keys.keys, api_keys.clients`

    siteA = await makeClient('site-a')
    siteB = await makeClient('site-b')
  })

  // without limits of its own, so public
  async function makeClient(site: string): Promise<string> {
    const { clientId } = await database.sql.begin((transaction) =>
      createSiteKey(transaction, { site, requestLimitPerWindow: 100 }),
    )

    return clientId
  }

  async function record(clientId: string, digest: string, visibility?: ReplayVisibility): Promise<string> {
    const parse = await database.sql.begin((transaction) => recordParse(transaction, clientId, digest, visibility))

    return parse.id
  }

  async function sentAgo(digest: string, interval: string): Promise<void> {
    await database.sql`
      UPDATE replays.client_parses SET requested_at = clock_timestamp() - ${interval}::interval WHERE digest = ${digest}
    `
  }

  test('a file sent again is the same parse, and another client sending it has its own', async () => {
    const first = await record(siteA, 'sha256:aa')

    expect(await record(siteA, 'sha256:aa')).toBe(first)
    expect(await record(siteB, 'sha256:aa')).not.toBe(first)
  })

  test('a parse belongs to the client that sent it', async () => {
    const id = await record(siteA, 'sha256:aa')

    expect(await findParse(database.sql, siteA, id)).toEqual({ id, digest: 'sha256:aa', visibility: 'public' })
    expect(await findParse(database.sql, siteB, id)).toBeNull()
  })

  test('a file sent again keeps its visibility until the client names another', async () => {
    const id = await record(siteA, 'sha256:aa', 'private')
    const visibility = async () => (await findParse(database.sql, siteA, id))?.visibility

    await record(siteA, 'sha256:aa')
    expect(await visibility()).toBe('private')

    await record(siteA, 'sha256:aa', 'public')
    expect(await visibility()).toBe('public')
  })

  test('the counts leave out the file being sent and files older than the pending window', async () => {
    await record(siteA, 'sha256:today')
    await record(siteA, 'sha256:sent')
    await record(siteA, 'sha256:week')
    await record(siteA, 'sha256:old')
    await record(siteB, 'sha256:other')
    // a day and a half back is yesterday in UTC whenever the test runs
    await sentAgo('sha256:week', '36 hours')
    await sentAgo('sha256:old', '8 days')

    const counts = await readParseCounts(database.sql, siteA, 'sha256:sent')

    expect(counts.sentToday).toBe(1)
    expect(counts.recentDigests.sort()).toEqual(['sha256:today', 'sha256:week'])
  })

  test('the public count adds up every public client, without invited ones', async () => {
    const invited = await makeClient('site-c')

    await database.sql.begin(async (transaction) => {
      await setClientLimits(transaction, siteB, { dailyParseLimit: 5, isPublic: true })
      await setClientLimits(transaction, invited, { dailyParseLimit: 5, isPublic: false })
    })

    await record(siteA, 'sha256:sent')
    await record(siteA, 'sha256:one')
    await record(siteB, 'sha256:sent')
    await record(siteB, 'sha256:week')
    await record(invited, 'sha256:two')
    await sentAgo('sha256:week', '36 hours')

    expect(await countPublicParsesToday(database.sql)).toBe(3)
    expect(await isSentToday(database.sql, siteA, 'sha256:sent')).toBe(true)
    expect(await isSentToday(database.sql, siteA, 'sha256:week')).toBe(false)
    expect(await isSentToday(database.sql, siteB, 'sha256:week')).toBe(false)
  })

  test('sending a file again counts it as sent today', async () => {
    await record(siteA, 'sha256:week')
    await sentAgo('sha256:week', '36 hours')
    await record(siteA, 'sha256:week')

    expect((await readParseCounts(database.sql, siteA, 'sha256:other')).sentToday).toBe(1)
  })
})

import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'bun:test'
import type { ReplayVisibility } from '@brawltome/contracts'
import type { TestDatabase } from '@brawltome/foundation/testing'
import { createTestDatabase } from '@brawltome/foundation/testing'
import { createClient } from '../clients'
import { countPublicParsesToday, findParse, isSentToday, readParseCounts, recordParse } from '../parses'
import { replayApiTablesOnly } from './own-tables'

const connectionString = process.env.DATABASE_URL

describe.skipIf(!connectionString)('replay-api parses', () => {
  let database: TestDatabase
  let siteA: string
  let siteB: string

  beforeAll(async () => {
    database = await createTestDatabase({ label: 'replay_api_parses', modules: [replayApiTablesOnly] })
  }, 20_000)

  afterAll(async () => {
    await database?.drop()
  }, 20_000)

  beforeEach(async () => {
    await database.sql`TRUNCATE replay_api.parses, replay_api.clients`

    siteA = (await createClient(database.sql, { name: 'site-a', dailyParseLimit: 500, requestLimitPerWindow: 100 }))
      .client.id

    siteB = (await createClient(database.sql, { name: 'site-b', dailyParseLimit: 500, requestLimitPerWindow: 100 }))
      .client.id
  })

  async function record(clientId: string, digest: string, visibility?: ReplayVisibility): Promise<string> {
    const parse = await database.sql.begin((transaction) => recordParse(transaction, clientId, digest, visibility))

    return parse.id
  }

  async function sentAgo(digest: string, interval: string): Promise<void> {
    await database.sql`
      UPDATE replay_api.parses SET requested_at = clock_timestamp() - ${interval}::interval WHERE digest = ${digest}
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
    await database.sql`UPDATE replay_api.clients SET is_public = true`

    const invited = await createClient(database.sql, { name: 'site-c', dailyParseLimit: 5, requestLimitPerWindow: 5 })

    await record(siteA, 'sha256:sent')
    await record(siteA, 'sha256:one')
    await record(siteB, 'sha256:sent')
    await record(siteB, 'sha256:week')
    await record(invited.client.id, 'sha256:two')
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

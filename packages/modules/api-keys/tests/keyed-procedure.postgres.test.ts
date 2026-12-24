import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'bun:test'
import type { RequestContext } from '@brawltome/foundation'
import type { TestDatabase } from '@brawltome/foundation/testing'
import { createTestDatabase, silentLogger } from '@brawltome/foundation/testing'
import { call } from '@orpc/server'
import type { ApiClientAdmission, ApiKeysRuntime } from '../index'
import { createKeyedOrInternalProcedure, createSiteKey, revokeSiteKey } from '../index'
import { apiKeysTestModules } from './test-modules'

const connectionString = process.env.DATABASE_URL

describe.skipIf(!connectionString)('an endpoint for keys and our own site', () => {
  let database: TestDatabase
  let admission: ApiClientAdmission
  let admittedClientIds: string[]
  let site: { clientId: string; key: string }

  beforeAll(async () => {
    database = await createTestDatabase({ label: 'keyed_procedure', modules: apiKeysTestModules })

    site = await database.sql.begin((transaction) =>
      createSiteKey(transaction, { site: 'partner', requestLimitPerWindow: 100 }),
    )
  }, 30_000)

  afterAll(async () => {
    await database?.drop()
  }, 20_000)

  beforeEach(() => {
    admission = { outcome: 'admitted' }
    admittedClientIds = []
  })

  function answerTo(context: Partial<RequestContext>): Promise<string> {
    const runtime: ApiKeysRuntime = {
      database,
      logger: silentLogger,
      apiKeys: {
        admitClient: async ({ clientId }) => {
          admittedClientIds.push(clientId)

          return admission
        },
        usageReaders: [],
      },
    }

    const procedure = createKeyedOrInternalProcedure(runtime, {}).handler(() => 'answer')

    return call(procedure, undefined, { context: { isInternalCaller: false, ...context } })
  }

  test('answers a key and counts the request against its client', async () => {
    expect(await answerTo({ apiKey: site.key })).toBe('answer')
    expect(admittedClientIds).toEqual([site.clientId])
  })

  test('answers the internal secret without a key and without counting', async () => {
    admission = { outcome: 'rate-limited', retryAfterSeconds: 60 }

    expect(await answerTo({ isInternalCaller: true })).toBe('answer')
    expect(admittedClientIds).toEqual([])
  })

  test('says that an internal secret is wrong, also next to a good key', async () => {
    const refusal = { code: 'UNAUTHORIZED', status: 401, message: 'The secret in x-internal-secret is wrong' }

    await expect(answerTo({ hasWrongInternalSecret: true })).rejects.toMatchObject(refusal)
    await expect(answerTo({ hasWrongInternalSecret: true, apiKey: site.key })).rejects.toMatchObject(refusal)
    expect(admittedClientIds).toEqual([])
  })

  test('refuses everyone else as the other keyed endpoints do', async () => {
    const other = await database.sql.begin((transaction) =>
      createSiteKey(transaction, { site: 'gone', requestLimitPerWindow: 100 }),
    )

    await revokeSiteKey(database.sql, 'gone')

    await expect(answerTo({})).rejects.toThrow('Send your key in the header Authorization: Bearer <key>')
    await expect(answerTo({ apiKey: 'bt_unknown' })).rejects.toThrow("This key isn't known")
    await expect(answerTo({ apiKey: other.key })).rejects.toMatchObject({ code: 'KEY_REVOKED' })

    admission = { outcome: 'rate-limited', retryAfterSeconds: 60 }

    await expect(answerTo({ apiKey: site.key })).rejects.toMatchObject({
      code: 'RATE_LIMITED',
      status: 429,
      data: { retryAfterSeconds: 60 },
    })
  })
})

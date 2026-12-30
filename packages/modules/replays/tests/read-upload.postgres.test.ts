import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { randomUUID } from 'node:crypto'
import { createPostgresAccounts } from '@brawltome/accounts'
import type { TestDatabase } from '@brawltome/foundation/testing'
import { createTestDatabase, silentLogger } from '@brawltome/foundation/testing'
import { claimJob, completeJob, failJob } from '../jobs'
import type { ReplaysDeps } from '../model'
import { readUpload } from '../reads'
import { uploadReplays } from '../upload'
import { makeLine } from './fixtures/lines'
import { fakeReplay } from './fixtures/replays'
import { createMemoryObjectStore, replaysTestModules } from './testing'

const connectionString = process.env.DATABASE_URL
const report = { build: 'dev-1', patches: ['11.00'], artFormat: null }

describe.skipIf(!connectionString)('where one upload stands', () => {
  let database: TestDatabase
  let deps: ReplaysDeps

  beforeAll(async () => {
    database = await createTestDatabase({ label: 'replays_read_upload', modules: replaysTestModules })

    const { accounts } = createPostgresAccounts(database)

    deps = { database, objectStore: createMemoryObjectStore(), artStore: null, accounts, logger: silentLogger }
  }, 20_000)

  afterAll(async () => {
    await database?.drop()
  }, 20_000)

  async function newAccount(): Promise<string> {
    const accountId = randomUUID()

    await database.sql`INSERT INTO accounts.users (id) VALUES (${accountId})`

    return accountId
  }

  async function sendReplay(accountId: string, byApp?: boolean): Promise<string> {
    const files = [new File([fakeReplay().bytes], 'a.replay')]
    const [outcome] = await uploadReplays(deps, { accountId, isOperator: false, files, byApp })

    return outcome?.uploadId as string
  }

  async function claimLease() {
    const claimed = await claimJob(deps, report)

    return { jobId: claimed?.jobId as string, leaseToken: claimed?.leaseToken as string }
  }

  test('it waits, is parsed, and then has its match', async () => {
    const accountId = await newAccount()
    const uploadId = await sendReplay(accountId)

    expect(await readUpload(database.sql, accountId, uploadId)).toEqual({
      uploadId,
      status: 'waiting',
      matchId: null,
      rejection: null,
    })

    const lease = await claimLease()

    expect((await readUpload(database.sql, accountId, uploadId))?.status).toBe('parsing')

    await completeJob(deps, { ...lease, line: makeLine({ patch: '11.00' }) })

    const done = await readUpload(database.sql, accountId, uploadId)

    expect(done).toMatchObject({ status: 'done', rejection: null })
    expect(done?.matchId).toBeString()
  })

  test('a refused one says why', async () => {
    const accountId = await newAccount()
    const uploadId = await sendReplay(accountId)

    await failJob(deps, { ...(await claimLease()), code: 'patch-not-supported', message: 'refused for the test' })

    expect(await readUpload(database.sql, accountId, uploadId)).toEqual({
      uploadId,
      status: 'rejected',
      matchId: null,
      rejection: 'patch-not-supported',
    })
  })

  test("another account's upload and one that never was are both unknown", async () => {
    const uploadId = await sendReplay(await newAccount())
    const other = await newAccount()

    expect(await readUpload(database.sql, other, uploadId)).toBeNull()
    expect(await readUpload(database.sql, other, randomUUID())).toBeNull()
  })

  test('an upload remembers whether the app sent it', async () => {
    const accountId = await newAccount()
    const fromApp = await sendReplay(accountId, true)
    const fromSite = await sendReplay(accountId)

    const uploads = await database.sql<Array<{ id: string; byApp: boolean }>>`
      SELECT id, by_app AS "byApp" FROM replays.uploads WHERE account_id = ${accountId}
    `

    expect(new Map(uploads.map(({ id, byApp }) => [id, byApp]))).toEqual(
      new Map([
        [fromApp, true],
        [fromSite, false],
      ]),
    )
  })
})

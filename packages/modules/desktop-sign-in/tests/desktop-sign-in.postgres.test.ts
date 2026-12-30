import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'bun:test'
import { createHash } from 'node:crypto'
import { createPostgresAccounts } from '@brawltome/accounts'
import type { TestDatabase } from '@brawltome/foundation/testing'
import { createTestDatabase } from '@brawltome/foundation/testing'
import { approveLink, denyLink, readLink, startLink } from '../db/links'
import { listSignedInPcs } from '../db/tokens'
import { generateUserCode } from '../domain/user-codes'
import type { DesktopSignIn } from '../index'
import { createPostgresDesktopSignIn } from '../index'
import { desktopSignInTestModules } from './test-modules'

const connectionString = process.env.DATABASE_URL

describe.skipIf(!connectionString)('signing the app in', () => {
  let database: TestDatabase
  let desktop: DesktopSignIn
  let signIns = 0

  beforeAll(async () => {
    database = await createTestDatabase({ label: 'desktop_sign_in', modules: desktopSignInTestModules })
    desktop = createPostgresDesktopSignIn(database)
  }, 30_000)

  afterAll(async () => {
    await database?.drop()
  }, 20_000)

  beforeEach(async () => {
    await database.sql`TRUNCATE desktop_sign_in.link_requests, desktop_sign_in.tokens`
  })

  function signInOnSite(displayName = 'Ada') {
    signIns += 1

    const profile = { providerAccountId: `discord-${signIns}`, displayName, avatarHash: null }

    return createPostgresAccounts(database).accounts.signInWithDiscord(profile)
  }

  async function makeAccount(): Promise<string> {
    return (await signInOnSite()).account.id
  }

  async function approvedLink(accountId: string, deviceName = 'ADA-PC') {
    const link = await desktop.startLink({ deviceName })

    await approveLink(database.sql, { userCode: link.userCode, accountId })

    return link
  }

  async function makeToken(accountId: string, deviceName?: string): Promise<string> {
    const { deviceSecret } = await approvedLink(accountId, deviceName)
    const poll = await desktop.pollLink(deviceSecret)

    if (poll.status !== 'approved') {
      throw new Error(`the link of account ${accountId} is ${poll.status}`)
    }

    return poll.token
  }

  async function endLinks(): Promise<void> {
    await database.sql`UPDATE desktop_sign_in.link_requests SET expires_at = clock_timestamp()`
  }

  async function setLastUse(age: string): Promise<void> {
    await database.sql`UPDATE desktop_sign_in.tokens SET last_used_at = clock_timestamp() - ${age}::interval`
  }

  async function readLastUse(): Promise<Date | undefined> {
    const [row] = await database.sql<Array<{ lastUsedAt: Date }>>`
      SELECT last_used_at AS "lastUsedAt" FROM desktop_sign_in.tokens
    `

    return row?.lastUsedAt
  }

  describe('a link', () => {
    test('waits for ten minutes, with the name of the pc', async () => {
      const accountId = await makeAccount()
      const { deviceSecret, userCode } = await desktop.startLink({ deviceName: ' ADA-PC ' })

      expect(await desktop.pollLink(deviceSecret)).toEqual({ status: 'waiting' })

      expect(await readLink(database.sql, { userCode, accountId })).toMatchObject({
        status: 'waiting',
        userCode,
        deviceName: 'ADA-PC',
      })

      const [{ seconds }] = await database.sql<Array<{ seconds: number }>>`
        SELECT round(extract(epoch FROM expires_at - created_at))::int AS seconds FROM desktop_sign_in.link_requests
      `

      expect(seconds).toBe(600)
    })

    test('that is approved hands its token out once', async () => {
      const { account } = await signInOnSite('Ada')
      const { deviceSecret } = await approvedLink(account.id)

      expect(await desktop.pollLink(deviceSecret)).toEqual({
        status: 'approved',
        token: expect.stringMatching(/^[A-Za-z0-9_-]{43}$/),
        account,
      })

      expect(await desktop.pollLink(deviceSecret)).toEqual({ status: 'expired' })
      expect(await listSignedInPcs(database.sql, account.id)).toHaveLength(1)
    })

    test('hands out one token when the app asks many times at once', async () => {
      const { deviceSecret } = await approvedLink(await makeAccount())
      const polls = await Promise.all(Array.from({ length: 8 }, () => desktop.pollLink(deviceSecret)))
      const approved = polls.filter(({ status }) => status === 'approved')
      const expired = polls.filter(({ status }) => status === 'expired')
      const [{ tokens }] = await database.sql`SELECT count(*)::int AS tokens FROM desktop_sign_in.tokens`

      expect([approved.length, expired.length]).toEqual([1, 7])
      expect(tokens).toBe(1)
    })

    test('that waits for another poll to claim it finds it claimed', async () => {
      const { deviceSecret } = await approvedLink(await makeAccount())
      const secondPoll = Promise.withResolvers<Awaited<ReturnType<DesktopSignIn['pollLink']>>>()

      await database.sql.begin(async (transaction) => {
        await transaction`UPDATE desktop_sign_in.link_requests SET status = 'claimed'`
        desktop.pollLink(deviceSecret).then(secondPoll.resolve, secondPoll.reject)

        // the poll read the link as approved and now waits for this transaction's lock on it
        await waitForLockedClaim()
      })

      expect(await secondPoll.promise).toEqual({ status: 'expired' })
      expect(await database.sql`SELECT id FROM desktop_sign_in.tokens`).toHaveLength(0)
    })

    async function waitForLockedClaim(): Promise<void> {
      for (let attempt = 0; attempt < 200; attempt++) {
        const waiting = await database.sql`
          SELECT pid FROM pg_stat_activity
          WHERE datname = current_database() AND wait_event_type = 'Lock' AND query LIKE '%WITH claimed%'
        `

        if (waiting.length > 0) {
          return
        }

        await Bun.sleep(10)
      }

      throw new Error('the second poll never waited for the first')
    }

    test('is expired everywhere once its time is over', async () => {
      const accountId = await makeAccount()
      const waiting = await desktop.startLink({ deviceName: 'ADA-PC' })
      const approved = await approvedLink(accountId)

      await endLinks()

      for (const { deviceSecret, userCode } of [waiting, approved]) {
        expect(await desktop.pollLink(deviceSecret)).toEqual({ status: 'expired' })
        expect(await readLink(database.sql, { userCode, accountId })).toEqual({ status: 'expired' })
        expect(await approveLink(database.sql, { userCode, accountId })).toBe('expired')
        expect(await denyLink(database.sql, { userCode, accountId })).toBe('expired')
      }

      expect(await listSignedInPcs(database.sql, accountId)).toEqual([])
    })

    test('that was never started is expired', async () => {
      const accountId = await makeAccount()
      const userCode = generateUserCode()

      expect(await desktop.pollLink('a'.repeat(43))).toEqual({ status: 'expired' })
      expect(await desktop.pollLink('not a secret')).toEqual({ status: 'expired' })
      expect(await readLink(database.sql, { userCode, accountId })).toEqual({ status: 'expired' })
      expect(await approveLink(database.sql, { userCode, accountId })).toBe('expired')
    })

    test('stays with the first account that approved it', async () => {
      const first = await makeAccount()
      const second = await makeAccount()
      const { deviceSecret, userCode } = await approvedLink(first)

      expect(await approveLink(database.sql, { userCode, accountId: second })).toBe('takenByAnother')
      expect(await denyLink(database.sql, { userCode, accountId: second })).toBe('takenByAnother')
      expect(await readLink(database.sql, { userCode, accountId: second })).toEqual({ status: 'takenByAnother' })
      expect(await readLink(database.sql, { userCode, accountId: first })).toMatchObject({ status: 'approved' })
      expect(await desktop.pollLink(deviceSecret)).toMatchObject({ status: 'approved', account: { id: first } })
      expect(await approveLink(database.sql, { userCode, accountId: first })).toBe('approved')
    })

    test('still says that the app is signed in after its time', async () => {
      const accountId = await makeAccount()
      const { deviceSecret, userCode } = await approvedLink(accountId)

      await desktop.pollLink(deviceSecret)
      await endLinks()

      expect(await readLink(database.sql, { userCode, accountId })).toMatchObject({ status: 'claimed' })
      expect(await approveLink(database.sql, { userCode, accountId })).toBe('approved')

      expect(await readLink(database.sql, { userCode, accountId: await makeAccount() })).toEqual({
        status: 'takenByAnother',
      })
    })

    test('can be taken back by who approved it, until the app has its token', async () => {
      const accountId = await makeAccount()
      const { deviceSecret, userCode } = await approvedLink(accountId)

      expect(await denyLink(database.sql, { userCode, accountId })).toBe('denied')
      expect(await desktop.pollLink(deviceSecret)).toEqual({ status: 'denied' })

      const fetched = await approvedLink(accountId)

      await desktop.pollLink(fetched.deviceSecret)

      expect(await denyLink(database.sql, { userCode: fetched.userCode, accountId })).toBe('alreadyApproved')
      expect(await listSignedInPcs(database.sql, accountId)).toHaveLength(1)
    })

    test('that is approved in its last seconds still gives the app time to fetch its token', async () => {
      const accountId = await makeAccount()
      const { userCode } = await desktop.startLink({ deviceName: 'ADA-PC' })

      await database.sql`
        UPDATE desktop_sign_in.link_requests SET expires_at = clock_timestamp() + interval '2 seconds'
      `

      await approveLink(database.sql, { userCode, accountId })

      const [link] = await database.sql`
        SELECT extract(epoch FROM expires_at - clock_timestamp())::float AS "secondsLeft"
        FROM desktop_sign_in.link_requests
      `

      expect(link?.secondsLeft).toBeGreaterThan(100)
      expect(link?.secondsLeft).toBeLessThanOrEqual(120)
    })

    test('that was denied gives no token, also when it is approved after that', async () => {
      const accountId = await makeAccount()
      const { deviceSecret, userCode } = await desktop.startLink({ deviceName: 'ADA-PC' })

      expect(await denyLink(database.sql, { userCode, accountId })).toBe('denied')
      expect(await denyLink(database.sql, { userCode, accountId })).toBe('denied')
      expect(await approveLink(database.sql, { userCode, accountId })).toBe('expired')
      expect(await desktop.pollLink(deviceSecret)).toEqual({ status: 'denied' })
    })

    test('takes another code when the first one is taken', async () => {
      const { userCode: taken } = await desktop.startLink({ deviceName: 'ADA-PC' })
      const free = generateUserCode()
      const codes = [taken, taken, free]

      const { userCode } = await startLink(database.sql, 'ADA-PC', () => codes.shift() ?? free)

      expect(userCode).toBe(free)
      await expect(startLink(database.sql, 'ADA-PC', () => taken)).rejects.toThrow('codes in a row were taken')
    })

    test('is deleted a day after it was started, once another one starts', async () => {
      const old = await desktop.startLink({ deviceName: 'OLD-PC' })
      const recent = await desktop.startLink({ deviceName: 'ADA-PC' })

      await database.sql`
        UPDATE desktop_sign_in.link_requests SET created_at = clock_timestamp() - interval '25 hours'
        WHERE user_code = ${old.userCode}
      `

      const { userCode } = await desktop.startLink({ deviceName: 'NEW-PC' })

      const kept = await database.sql<Array<{ code: string }>>`
        SELECT user_code AS code FROM desktop_sign_in.link_requests
      `

      expect(kept.map(({ code }) => code).sort()).toEqual([recent.userCode, userCode].map(String).sort())
    })
  })

  describe('a token', () => {
    test('signs in as the account that approved it', async () => {
      const { account } = await signInOnSite('Ada')
      const token = await makeToken(account.id)

      expect(await desktop.authenticate(token)).toEqual({ status: 'signedIn', account, tokenId: expect.any(String) })
    })

    test('and the secret it was asked for with are stored as hashes only', async () => {
      const { deviceSecret } = await approvedLink(await makeAccount())
      const poll = await desktop.pollLink(deviceSecret)
      const token = poll.status === 'approved' ? poll.token : 'no token'
      const rows = await database.sql`SELECT * FROM desktop_sign_in.tokens CROSS JOIN desktop_sign_in.link_requests`
      const stored = JSON.stringify(rows)

      expect(stored).not.toContain(token)
      expect(stored).not.toContain(deviceSecret)
      expect(stored).toContain(createHash('sha256').update(token).digest('hex'))
    })

    test('that is missing, malformed or was never made is signed out', async () => {
      for (const token of [null, '', 'short', 'a'.repeat(43)]) {
        expect(await desktop.authenticate(token)).toEqual({ status: 'signedOut' })
      }
    })

    test('is no session, and a session is no token', async () => {
      const { account, sessionToken } = await signInOnSite()
      const token = await makeToken(account.id)

      expect(await createPostgresAccounts(database).accounts.authenticate(token)).toEqual({ status: 'anonymous' })
      expect(await desktop.authenticate(sessionToken)).toEqual({ status: 'signedOut' })
    })

    test('stops working after 90 days without use, and any use starts them again', async () => {
      const accountId = await makeAccount()
      const token = await makeToken(accountId)

      await setLastUse('89 days 23 hours 59 minutes')
      expect((await desktop.authenticate(token)).status).toBe('signedIn')

      await setLastUse('89 days')
      expect((await desktop.authenticate(token)).status).toBe('signedIn')

      await setLastUse('90 days')
      expect((await desktop.authenticate(token)).status).toBe('signedOut')
      expect(await listSignedInPcs(database.sql, accountId)).toEqual([])
    })

    test('notes when it was last used, at most once a minute', async () => {
      const token = await makeToken(await makeAccount())

      await setLastUse('30 seconds')

      const noted = await readLastUse()

      await desktop.authenticate(token)
      expect(await readLastUse()).toEqual(noted)

      await setLastUse('61 seconds')

      const old = await readLastUse()

      await desktop.authenticate(token)
      expect((await readLastUse())?.getTime()).toBeGreaterThan(old?.getTime() ?? Infinity)
    })

    test('that was signed out no longer works and leaves the list, and the other pc stays', async () => {
      const accountId = await makeAccount()
      const laptop = await makeToken(accountId, 'LAPTOP')

      await makeToken(accountId, 'ADA-PC')

      expect((await listSignedInPcs(database.sql, accountId)).map(({ deviceName }) => deviceName)).toEqual([
        'ADA-PC',
        'LAPTOP',
      ])

      const authentication = await desktop.authenticate(laptop)
      const tokenId = authentication.status === 'signedIn' ? authentication.tokenId : ''

      expect(await desktop.signOut({ tokenId, accountId: await makeAccount() })).toBe(false)
      expect((await desktop.authenticate(laptop)).status).toBe('signedIn')

      expect(await desktop.signOut({ tokenId, accountId })).toBe(true)
      expect(await desktop.signOut({ tokenId, accountId })).toBe(false)
      expect(await desktop.authenticate(laptop)).toEqual({ status: 'signedOut' })
      expect((await listSignedInPcs(database.sql, accountId)).map(({ deviceName }) => deviceName)).toEqual(['ADA-PC'])
    })

    test('goes with its account', async () => {
      const accountId = await makeAccount()
      const token = await makeToken(accountId)

      await database.sql`DELETE FROM accounts.users WHERE id = ${accountId}`

      expect(await desktop.authenticate(token)).toEqual({ status: 'signedOut' })
    })
  })
})

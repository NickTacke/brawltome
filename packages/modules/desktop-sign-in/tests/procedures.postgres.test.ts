import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'bun:test'
import { randomUUID } from 'node:crypto'
import { createPostgresAccounts } from '@brawltome/accounts'
import type { TestDatabase } from '@brawltome/foundation/testing'
import { createTestDatabase, silentLogger } from '@brawltome/foundation/testing'
import { call, ORPCError } from '@orpc/server'
import { createDesktopSignInProcedures } from '../api/procedures'
import type { DesktopSignIn } from '../index'
import { createPostgresDesktopSignIn, formatUserCode } from '../index'
import { desktopSignInTestModules } from './test-modules'

const connectionString = process.env.DATABASE_URL

type Caller = { context: { isInternalCaller: boolean; visitorSessionToken?: string } }
type Visitor = Caller & { accountId: string }

describe.skipIf(!connectionString)('what the site calls to sign the app in', () => {
  let database: TestDatabase
  let desktop: DesktopSignIn
  let procedures: ReturnType<typeof createDesktopSignInProcedures>

  beforeAll(async () => {
    database = await createTestDatabase({ label: 'desktop_procedures', modules: desktopSignInTestModules })
    desktop = createPostgresDesktopSignIn(database)
    procedures = createDesktopSignInProcedures({ database, logger: silentLogger })
  }, 30_000)

  afterAll(async () => {
    await database?.drop()
  }, 20_000)

  beforeEach(async () => {
    await database.sql`TRUNCATE desktop_sign_in.link_requests, desktop_sign_in.tokens`
  })

  async function signIn(): Promise<Visitor> {
    const profile = { providerAccountId: randomUUID(), displayName: 'Ada', avatarHash: null }
    const { account, sessionToken } = await createPostgresAccounts(database).accounts.signInWithDiscord(profile)

    return { context: { isInternalCaller: true, visitorSessionToken: sessionToken }, accountId: account.id }
  }

  async function startLink() {
    const { deviceSecret, userCode } = await desktop.startLink({ deviceName: 'ADA-PC' })

    return { deviceSecret, code: formatUserCode(userCode) }
  }

  // from the page that shows this visitor's account
  function approve(code: string, visitor: Visitor) {
    return call(procedures.approve, { code, accountId: visitor.accountId }, visitor)
  }

  async function signInPc(visitor: Visitor): Promise<string> {
    const { deviceSecret, code } = await startLink()

    await approve(code, visitor)

    const poll = await desktop.pollLink(deviceSecret)

    return poll.status === 'approved' ? poll.token : poll.status
  }

  async function errorCode(work: Promise<unknown>): Promise<string> {
    try {
      await work
    } catch (error) {
      return error instanceof ORPCError ? error.code : String(error)
    }

    return 'no error'
  }

  // every procedure once, as this caller
  function callAll(caller: Caller, code: string, tokenId: string) {
    return [
      () => call(procedures.link, { code }, caller),
      () => call(procedures.approve, { code, accountId: randomUUID() }, caller),
      () => call(procedures.deny, { code }, caller),
      () => call(procedures.pcs, undefined, caller),
      () => call(procedures.signOutPc, { tokenId }, caller),
    ]
  }

  test('a visitor sees the link they were sent', async () => {
    const { code } = await startLink()

    expect(await call(procedures.link, { code: code.toLowerCase() }, await signIn())).toEqual({
      status: 'waiting',
      userCode: code,
      deviceName: 'ADA-PC',
      expiresAt: expect.any(String),
    })
  })

  test('approving lets the app get a token for the visitor, whose pc is then listed', async () => {
    const visitor = await signIn()
    const { deviceSecret, code } = await startLink()

    expect(await approve(code, visitor)).toEqual({ outcome: 'approved' })
    expect((await desktop.pollLink(deviceSecret)).status).toBe('approved')
    expect(await call(procedures.link, { code }, visitor)).toMatchObject({ status: 'claimed' })

    expect(await call(procedures.pcs, undefined, visitor)).toEqual([
      {
        tokenId: expect.any(String),
        deviceName: 'ADA-PC',
        createdAt: expect.any(String),
        lastUsedAt: expect.any(String),
      },
    ])
  })

  test('nobody is approved from a page that shows another account', async () => {
    const shown = await signIn()
    const visitor = await signIn()
    const { deviceSecret, code } = await startLink()

    expect(await call(procedures.approve, { code, accountId: shown.accountId }, visitor)).toEqual({
      outcome: 'otherAccount',
    })

    expect(await desktop.pollLink(deviceSecret)).toEqual({ status: 'waiting' })
  })

  test('denying ends the link', async () => {
    const visitor = await signIn()
    const { deviceSecret, code } = await startLink()

    expect(await call(procedures.deny, { code }, visitor)).toEqual({ outcome: 'denied' })
    expect(await desktop.pollLink(deviceSecret)).toEqual({ status: 'denied' })
    expect(await call(procedures.pcs, undefined, visitor)).toEqual([])
  })

  test('an expired link and a code that is none both answer expired', async () => {
    const visitor = await signIn()
    const { code } = await startLink()

    await database.sql`UPDATE desktop_sign_in.link_requests SET expires_at = clock_timestamp()`

    for (const wrong of [code, 'ABCD-2345', 'https://evil.test', '']) {
      expect(await call(procedures.link, { code: wrong }, visitor)).toEqual({ status: 'expired' })
      expect(await approve(wrong, visitor)).toEqual({ outcome: 'expired' })
      expect(await call(procedures.deny, { code: wrong }, visitor)).toEqual({ outcome: 'expired' })
    }
  })

  test("another account can't take over, end or sign out somebody's pc", async () => {
    const owner = await signIn()
    const other = await signIn()
    const { deviceSecret, code } = await startLink()

    await approve(code, owner)

    expect(await call(procedures.link, { code }, other)).toEqual({ status: 'takenByAnother' })
    expect(await approve(code, other)).toEqual({ outcome: 'takenByAnother' })
    expect(await call(procedures.deny, { code }, other)).toEqual({ outcome: 'takenByAnother' })

    expect((await desktop.pollLink(deviceSecret)).status).toBe('approved')

    const [pc] = await call(procedures.pcs, undefined, owner)
    const tokenId = pc?.tokenId ?? ''

    expect(await call(procedures.pcs, undefined, other)).toEqual([])
    expect(await call(procedures.signOutPc, { tokenId }, other)).toEqual({ isSignedOut: false })
    expect(await call(procedures.pcs, undefined, owner)).toHaveLength(1)
  })

  test('a visitor signs a pc out, and its token stops working', async () => {
    const visitor = await signIn()
    const token = await signInPc(visitor)
    const [pc] = await call(procedures.pcs, undefined, visitor)
    const tokenId = pc?.tokenId ?? ''

    expect(await call(procedures.signOutPc, { tokenId }, visitor)).toEqual({ isSignedOut: true })
    expect(await call(procedures.signOutPc, { tokenId }, visitor)).toEqual({ isSignedOut: false })
    expect(await call(procedures.pcs, undefined, visitor)).toEqual([])
    expect(await desktop.authenticate(token)).toEqual({ status: 'signedOut' })
  })

  test('a signed-out visitor gets nothing and changes nothing', async () => {
    const { deviceSecret, code } = await startLink()
    const signedOut: Caller = { context: { isInternalCaller: true } }
    const madeUp: Caller = { context: { isInternalCaller: true, visitorSessionToken: 'made-up' } }

    for (const caller of [signedOut, madeUp]) {
      for (const callProcedure of callAll(caller, code, randomUUID())) {
        expect(await errorCode(callProcedure())).toBe('UNAUTHORIZED')
      }
    }

    expect(await desktop.pollLink(deviceSecret)).toEqual({ status: 'waiting' })
  })

  test("the app's own token does not open them", async () => {
    const visitorSessionToken = await signInPc(await signIn())
    const { code } = await startLink()

    for (const callProcedure of callAll(
      { context: { isInternalCaller: true, visitorSessionToken } },
      code,
      randomUUID(),
    )) {
      expect(await errorCode(callProcedure())).toBe('UNAUTHORIZED')
    }
  })

  test('only the site can call them', async () => {
    const { context } = await signIn()
    const outside: Caller = { context: { ...context, isInternalCaller: false } }

    for (const callProcedure of callAll(outside, 'ABCD-2345', randomUUID())) {
      expect(await errorCode(callProcedure())).toBe('FORBIDDEN')
    }
  })
})

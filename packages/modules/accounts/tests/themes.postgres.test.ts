import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { randomUUID } from 'node:crypto'
import { MAX_SAVED_THEMES as contractLimit } from '@brawltome/contracts'
import type { TestDatabase } from '@brawltome/foundation/testing'
import { createTestDatabase, silentLogger } from '@brawltome/foundation/testing'
import { call, ORPCError } from '@orpc/server'
import { createAccountProcedures } from '../api/procedures'
import { MAX_SAVED_THEMES } from '../domain/themes'
import { createPostgresAccounts } from '../index'
import { accountsTestModules } from '../testing'

let database: TestDatabase
let procedures: ReturnType<typeof createAccountProcedures>
let discordIdCounter = 0

beforeAll(async () => {
  database = await createTestDatabase({ label: 'accounts_themes', modules: accountsTestModules })
  procedures = createAccountProcedures({ database, logger: silentLogger })
}, 30_000)

afterAll(async () => {
  await database?.drop()
})

function visitor(sessionToken?: string) {
  return { context: { isInternalCaller: true, visitorSessionToken: sessionToken } }
}

async function signIn() {
  discordIdCounter += 1

  const profile = { providerAccountId: `discord-${discordIdCounter}`, displayName: 'Ada', avatarHash: null }
  const { account, sessionToken } = await createPostgresAccounts(database).accounts.signInWithDiscord(profile)

  return { accountId: account.id, asVisitor: visitor(sessionToken) }
}

function theme(name = 'Night') {
  return { id: randomUUID(), name, page: '#101010', accent: '#ffc799' }
}

async function failureCode(work: Promise<unknown>): Promise<string> {
  try {
    await work
  } catch (error) {
    if (error instanceof ORPCError) {
      return error.code
    }

    throw error
  }

  throw new Error('expected the call to fail')
}

describe('the themes of an account', () => {
  test('are empty until the account saves or chooses one', async () => {
    const { asVisitor } = await signIn()

    expect(await call(procedures.themes, undefined, asVisitor)).toEqual({ selectedId: null, saved: [] })
  })

  test('come back in the order they were saved', async () => {
    const { asVisitor } = await signIn()
    const first = theme('First')
    const second = theme('Second')

    await call(procedures.saveTheme, first, asVisitor)

    expect((await call(procedures.saveTheme, second, asVisitor)).saved).toEqual([first, second])
  })

  test('saving a theme again replaces it in place', async () => {
    const { asVisitor } = await signIn()
    const first = theme('First')
    const second = theme('Second')
    const renamed = { ...first, name: 'Renamed', accent: '#54a0f8' }

    await call(procedures.saveTheme, first, asVisitor)
    await call(procedures.saveTheme, second, asVisitor)

    expect((await call(procedures.saveTheme, renamed, asVisitor)).saved).toEqual([renamed, second])
  })

  test('keep the chosen one, whether the account made it or the site did', async () => {
    const { asVisitor } = await signIn()
    const own = theme()

    await call(procedures.saveTheme, own, asVisitor)

    expect((await call(procedures.selectTheme, { id: own.id }, asVisitor)).selectedId).toBe(own.id)
    expect((await call(procedures.selectTheme, { id: 'midnight' }, asVisitor)).selectedId).toBe('midnight')
  })

  test('deleting the chosen theme leaves none chosen', async () => {
    const { asVisitor } = await signIn()
    const own = theme()

    await call(procedures.saveTheme, own, asVisitor)
    await call(procedures.selectTheme, { id: own.id }, asVisitor)

    expect(await call(procedures.deleteTheme, { id: own.id }, asVisitor)).toEqual({ selectedId: null, saved: [] })
  })

  test('a deleted theme can no longer be chosen', async () => {
    const { asVisitor } = await signIn()
    const own = theme()

    await call(procedures.saveTheme, own, asVisitor)
    await call(procedures.deleteTheme, { id: own.id }, asVisitor)

    expect(await failureCode(call(procedures.selectTheme, { id: own.id }, asVisitor))).toBe('NOT_FOUND')
    expect((await call(procedures.themes, undefined, asVisitor)).selectedId).toBeNull()
  })

  test("another account's theme can't be chosen", async () => {
    const ada = await signIn()
    const grace = await signIn()
    const own = theme()

    await call(procedures.saveTheme, own, ada.asVisitor)

    expect(await failureCode(call(procedures.selectTheme, { id: own.id }, grace.asVisitor))).toBe('NOT_FOUND')
  })

  test('choosing and deleting at the same moment never leaves a deleted theme chosen', async () => {
    const { asVisitor } = await signIn()

    for (let round = 0; round < 20; round += 1) {
      const own = theme()

      await call(procedures.saveTheme, own, asVisitor)

      await Promise.allSettled([
        call(procedures.selectTheme, { id: own.id }, asVisitor),
        call(procedures.deleteTheme, { id: own.id }, asVisitor),
      ])

      expect(await call(procedures.themes, undefined, asVisitor)).toEqual({ selectedId: null, saved: [] })
    }
  })

  test('deleting another theme keeps the chosen one', async () => {
    const { asVisitor } = await signIn()
    const own = theme()

    await call(procedures.saveTheme, own, asVisitor)
    await call(procedures.selectTheme, { id: 'vesper' }, asVisitor)

    expect((await call(procedures.deleteTheme, { id: own.id }, asVisitor)).selectedId).toBe('vesper')
  })

  test('stay with their account, even when two accounts save one under the same id', async () => {
    const ada = await signIn()
    const grace = await signIn()
    const shared = theme('Ada')

    await call(procedures.saveTheme, shared, ada.asVisitor)
    await call(procedures.saveTheme, { ...shared, name: 'Grace' }, grace.asVisitor)
    await call(procedures.selectTheme, { id: shared.id }, ada.asVisitor)
    await call(procedures.selectTheme, { id: shared.id }, grace.asVisitor)
    await call(procedures.deleteTheme, { id: shared.id }, grace.asVisitor)

    expect(await call(procedures.themes, undefined, grace.asVisitor)).toEqual({ selectedId: null, saved: [] })

    await call(procedures.selectTheme, { id: 'midnight' }, grace.asVisitor)

    expect(await call(procedures.themes, undefined, ada.asVisitor)).toEqual({ selectedId: shared.id, saved: [shared] })
  })
})

describe('the limit of saved themes', () => {
  test('is the one the site is told', () => {
    expect(contractLimit).toBe(MAX_SAVED_THEMES)
  })

  test('holds when many are saved at the same moment', async () => {
    const { asVisitor } = await signIn()
    const attempts = Array.from({ length: MAX_SAVED_THEMES + 3 }, (_, index) => theme(`Theme ${index}`))
    const results = await Promise.allSettled(attempts.map((next) => call(procedures.saveTheme, next, asVisitor)))
    const refused = results.filter(({ status }) => status === 'rejected')

    expect(refused).toHaveLength(3)
    expect((await call(procedures.themes, undefined, asVisitor)).saved).toHaveLength(MAX_SAVED_THEMES)
  })

  test('still lets a full account change a theme', async () => {
    const { asVisitor } = await signIn()
    const all = Array.from({ length: MAX_SAVED_THEMES }, (_, index) => theme(`Theme ${index}`))

    for (const next of all) {
      await call(procedures.saveTheme, next, asVisitor)
    }

    const renamed = { ...theme('Renamed'), id: all[0]?.id ?? '' }

    expect((await call(procedures.saveTheme, renamed, asVisitor)).saved[0]).toEqual(renamed)
    expect(await failureCode(call(procedures.saveTheme, theme('One more'), asVisitor))).toBe('BAD_REQUEST')
  })
})

describe('who may read and change them', () => {
  test('nobody without a session', async () => {
    expect(await failureCode(call(procedures.themes, undefined, visitor()))).toBe('UNAUTHORIZED')
    expect(await failureCode(call(procedures.saveTheme, theme(), visitor()))).toBe('UNAUTHORIZED')
    expect(await failureCode(call(procedures.deleteTheme, { id: randomUUID() }, visitor()))).toBe('UNAUTHORIZED')
    expect(await failureCode(call(procedures.selectTheme, { id: 'slate' }, visitor()))).toBe('UNAUTHORIZED')
  })

  test.each([
    ['a colour that is not a plain hex value', { page: 'url(https://example.com)' }],
    ['a name with a control character', { name: 'a\u0000b' }],
    ['a name that is too long', { name: 'x'.repeat(25) }],
    ['an id in capitals', { id: randomUUID().toUpperCase() }],
  ])('refuses %s', async (_reason, change) => {
    const { asVisitor } = await signIn()

    expect(await failureCode(call(procedures.saveTheme, { ...theme(), ...change }, asVisitor))).toBe('BAD_REQUEST')
  })

  test('deleting an account deletes its themes', async () => {
    const { accountId, asVisitor } = await signIn()

    await call(procedures.saveTheme, theme(), asVisitor)
    await database.sql`DELETE FROM accounts.users WHERE id = ${accountId}`

    const left = await database.sql`SELECT id FROM accounts.themes WHERE account_id = ${accountId}`

    expect(left).toHaveLength(0)
  })
})

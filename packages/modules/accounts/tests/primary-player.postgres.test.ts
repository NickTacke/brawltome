import { afterAll, beforeAll, describe, expect, mock, test } from 'bun:test'
import type { TestDatabase } from '@brawltome/foundation/testing'
import { createTestDatabase } from '@brawltome/foundation/testing'
import { createPostgresAccounts } from '../index'
import { accountsTestModules } from '../testing'

let database: TestDatabase
let runtime: ReturnType<typeof createPostgresAccounts>

beforeAll(async () => {
  database = await createTestDatabase({ label: 'primary_player', modules: accountsTestModules })
  runtime = createPostgresAccounts(database)
}, 30_000)

afterAll(async () => {
  await database?.drop()
})

describe('Primary Player PostgreSQL', () => {
  test('atomically allows only one account to own a player and keeps both attempts', async () => {
    const [firstAccount, secondAccount] = await Promise.all([
      runtime.accounts.signInWithDiscord({ providerAccountId: 'discord-1', displayName: 'One', avatarHash: null }),
      runtime.accounts.signInWithDiscord({ providerAccountId: 'discord-2', displayName: 'Two', avatarHash: null }),
    ])

    const [firstAttempt, secondAttempt] = await Promise.all([
      runtime.accounts.beginPrimaryPlayerVerification({
        accountId: firstAccount.account.id,
        steamId: 'steam-1',
        idempotencyKey: 'nonce-1',
      }),
      runtime.accounts.beginPrimaryPlayerVerification({
        accountId: secondAccount.account.id,
        steamId: 'steam-2',
        idempotencyKey: 'nonce-2',
      }),
    ])

    const duplicateAttempt = await runtime.accounts.beginPrimaryPlayerVerification({
      accountId: firstAccount.account.id,
      steamId: 'steam-1',
      idempotencyKey: 'nonce-1',
    })

    expect(duplicateAttempt.id).toBe(firstAttempt.id)

    const evidence = {
      brawlhallaId: 42,
      name: 'Ada',
      checkedAt: new Date('2026-08-10T10:01:00.000Z'),
      source: 'brawlhalla-v0-steam-search' as const,
    }

    const resolver = { resolve: async () => evidence }

    const outcomes = await Promise.all([
      runtime.accounts.resolvePrimaryPlayerVerification(firstAttempt.id, resolver),
      runtime.accounts.resolvePrimaryPlayerVerification(secondAttempt.id, resolver),
    ])

    expect(outcomes.map(({ status }) => status).sort()).toEqual(['conflict', 'verified'])

    const replayedOutcomes = await Promise.all([
      runtime.accounts.resolvePrimaryPlayerVerification(firstAttempt.id, resolver),
      runtime.accounts.resolvePrimaryPlayerVerification(secondAttempt.id, resolver),
    ])

    expect(replayedOutcomes).toEqual(outcomes)

    const thirdAccount = await runtime.accounts.signInWithDiscord({
      providerAccountId: 'discord-3',
      displayName: 'Three',
      avatarHash: null,
    })

    const [thirdAttempt, competingAttempt] = await Promise.all([
      runtime.accounts.beginPrimaryPlayerVerification({
        accountId: thirdAccount.account.id,
        steamId: 'steam-3a',
        idempotencyKey: 'nonce-3a',
      }),
      runtime.accounts.beginPrimaryPlayerVerification({
        accountId: thirdAccount.account.id,
        steamId: 'steam-3b',
        idempotencyKey: 'nonce-3b',
      }),
    ])

    const sameAccountOutcomes = await Promise.all([
      runtime.accounts.resolvePrimaryPlayerVerification(thirdAttempt.id, {
        resolve: async () => ({ ...evidence, brawlhallaId: 100, name: 'Three A' }),
      }),
      runtime.accounts.resolvePrimaryPlayerVerification(competingAttempt.id, {
        resolve: async () => ({ ...evidence, brawlhallaId: 101, name: 'Three B' }),
      }),
    ])

    expect(sameAccountOutcomes.map(({ status }) => status).sort()).toEqual(['conflict', 'verified'])

    const replayedProof = await Promise.allSettled([
      runtime.accounts.beginPrimaryPlayerVerification({
        accountId: firstAccount.account.id,
        steamId: 'shared-steam',
        idempotencyKey: 'shared-openid-nonce',
      }),
      runtime.accounts.beginPrimaryPlayerVerification({
        accountId: secondAccount.account.id,
        steamId: 'shared-steam',
        idempotencyKey: 'shared-openid-nonce',
      }),
    ])

    expect(replayedProof.map(({ status }) => status).sort()).toEqual(['fulfilled', 'rejected'])

    const fourthAccount = await runtime.accounts.signInWithDiscord({
      providerAccountId: 'discord-4',
      displayName: 'Four',
      avatarHash: null,
    })

    const pendingAttempt = await runtime.accounts.beginPrimaryPlayerVerification({
      accountId: fourthAccount.account.id,
      steamId: 'steam-4',
      idempotencyKey: 'nonce-4',
    })

    let falseOwnershipError: unknown

    try {
      await database.sql`
        INSERT INTO accounts.primary_players (
          account_id, brawlhalla_id, player_name, verified_at, verification_attempt_id
        ) VALUES (${fourthAccount.account.id}, 999, 'False owner', now(), ${pendingAttempt.id})
      `
    } catch (error) {
      falseOwnershipError = error
    }

    expect((falseOwnershipError as Error).message).toContain('requires the account')

    const [{ owners, attempts }] = await database.sql<[{ owners: number; attempts: number }]>`
      SELECT
        (SELECT count(*)::int FROM accounts.primary_players) AS owners,
        (SELECT count(*)::int FROM accounts.primary_player_verification_attempts) AS attempts
    `

    expect({ owners, attempts }).toEqual({ owners: 2, attempts: 6 })
    let immutableError: unknown

    try {
      await database.sql.unsafe('DELETE FROM accounts.primary_player_verification_attempts WHERE id = $1', [
        firstAttempt.id,
      ])
    } catch (error) {
      immutableError = error
    }

    expect(immutableError).toBeInstanceOf(Error)
    expect((immutableError as Error).message).toContain('immutable')
  }, 10_000)

  test('a failed attempt stays failed when another run finds the player', async () => {
    const { account } = await runtime.accounts.signInWithDiscord({
      providerAccountId: 'discord-failed',
      displayName: 'Ada',
      avatarHash: null,
    })

    const attempt = await runtime.accounts.beginPrimaryPlayerVerification({
      accountId: account.id,
      steamId: 'steam-failed',
      idempotencyKey: 'nonce-failed',
    })

    const evidence = {
      brawlhallaId: 4242,
      name: 'Ada',
      checkedAt: new Date('2026-08-10T10:01:00.000Z'),
      source: 'brawlhalla-v0-steam-search' as const,
    }

    // the attempt fails in one run while another run is still looking the player up
    const overtaken = await runtime.accounts.resolvePrimaryPlayerVerification(attempt.id, {
      resolve: async () => {
        await runtime.accounts.resolvePrimaryPlayerVerification(attempt.id, { resolve: async () => null })

        return evidence
      },
    })

    const resolveAgain = mock(async () => evidence)
    const replayed = await runtime.accounts.resolvePrimaryPlayerVerification(attempt.id, { resolve: resolveAgain })

    expect(overtaken.status).toBe('failed')
    expect(replayed).toEqual(overtaken)
    expect(resolveAgain).not.toHaveBeenCalled()
    expect((await runtime.accounts.getPrimaryPlayerVerificationState(account.id)).primaryPlayer).toBeNull()
  })
})

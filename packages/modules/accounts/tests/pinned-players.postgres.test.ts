import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { randomUUID } from 'node:crypto'
import type { TestDatabase } from '@brawltome/foundation/testing'
import { createTestDatabase } from '@brawltome/foundation/testing'
import { InvalidPinnedPlayerError, MAX_PINNED_PLAYERS } from '../domain/accounts'
import { createPostgresAccounts } from '../index'
import { accountsTestModules } from '../testing'

let database: TestDatabase
let runtime: ReturnType<typeof createPostgresAccounts>

beforeAll(async () => {
  database = await createTestDatabase({ label: 'accounts_pins', modules: accountsTestModules })
  runtime = createPostgresAccounts(database)
}, 30_000)

afterAll(async () => {
  await database?.drop()
})

async function signIn(providerAccountId: string) {
  return runtime.accounts.signInWithDiscord({ providerAccountId, displayName: providerAccountId, avatarHash: null })
}

function pinnedIds(
  players: Awaited<ReturnType<ReturnType<typeof createPostgresAccounts>['accounts']['getPinnedPlayers']>>,
) {
  return players.map(({ brawlhallaId }) => brawlhallaId)
}

describe('Pinned Players PostgreSQL', () => {
  test('does not count a retained Primary Player toward the managed pin cap', async () => {
    const { account } = await signIn('pinned-player-cap')
    const primaryBrawlhallaId = 999
    const attemptId = randomUUID()

    await database.sql`
      INSERT INTO accounts.primary_player_verification_attempts (
        id, account_id, proof_provider, proof_subject, idempotency_key, started_at
      ) VALUES (${attemptId}, ${account.id}, 'steam', 'primary-test', ${attemptId}, now())
    `

    await database.sql`
      INSERT INTO accounts.primary_player_verification_outcomes (
        attempt_id, status, brawlhalla_id, player_name, evidence_source, evidence_checked_at, completed_at
      ) VALUES (${attemptId}, 'verified', ${primaryBrawlhallaId}, 'Primary', 'test', now(), now())
    `

    await database.sql`
      INSERT INTO accounts.primary_players (
        account_id, brawlhalla_id, player_name, verified_at, verification_attempt_id
      ) VALUES (${account.id}, ${primaryBrawlhallaId}, 'Primary', now(), ${attemptId})
    `

    await database.sql`
      INSERT INTO accounts.pinned_players (account_id, brawlhalla_id, position)
      VALUES (${account.id}, ${primaryBrawlhallaId}, 0)
    `

    expect(await runtime.accounts.pinPlayer(account.id, primaryBrawlhallaId)).toMatchObject({
      brawlhallaId: primaryBrawlhallaId,
    })

    for (let id = 1; id < MAX_PINNED_PLAYERS; id += 1) {
      await runtime.accounts.pinPlayer(account.id, id)
    }

    expect(await runtime.accounts.pinPlayer(account.id, MAX_PINNED_PLAYERS)).toMatchObject({
      brawlhallaId: MAX_PINNED_PLAYERS,
    })

    await expect(runtime.accounts.pinPlayer(account.id, MAX_PINNED_PLAYERS + 1)).rejects.toThrow(
      'Pinned Players cannot exceed 20',
    )

    const expectedIds = [primaryBrawlhallaId, ...Array.from({ length: MAX_PINNED_PLAYERS }, (_, index) => index + 1)]

    expect(pinnedIds(await runtime.accounts.getPinnedPlayers(account.id))).toEqual(expectedIds)
    const managedReorderedIds = [primaryBrawlhallaId, 2, 1, ...expectedIds.slice(3)]

    expect(pinnedIds(await runtime.accounts.reorderPinnedPlayers(account.id, managedReorderedIds))).toEqual(
      managedReorderedIds,
    )

    await expect(
      runtime.accounts.reorderPinnedPlayers(account.id, [1, primaryBrawlhallaId, ...expectedIds.slice(2)]),
    ).rejects.toThrow('Primary Player position cannot be changed')

    expect(pinnedIds(await runtime.accounts.getPinnedPlayers(account.id))).toEqual(managedReorderedIds)
  }, 15_000)

  test('allows idempotent existing pins and legacy-over-cap reorder while capping new additions', async () => {
    const { account } = await signIn('pinned-player-cap-without-primary')

    for (let id = 1; id <= MAX_PINNED_PLAYERS; id += 1) {
      await runtime.accounts.pinPlayer(account.id, id)
    }

    expect(MAX_PINNED_PLAYERS).toBe(20)
    expect(await runtime.accounts.pinPlayer(account.id, 1)).toMatchObject({ brawlhallaId: 1 })
    await expect(runtime.accounts.pinPlayer(account.id, 21)).rejects.toThrow('Pinned Players cannot exceed 20')

    expect(pinnedIds(await runtime.accounts.getPinnedPlayers(account.id))).toEqual(
      Array.from({ length: 20 }, (_, index) => index + 1),
    )

    const reordered = await runtime.accounts.reorderPinnedPlayers(
      account.id,
      Array.from({ length: 20 }, (_, index) => 20 - index),
    )

    expect(pinnedIds(reordered)).toEqual(Array.from({ length: 20 }, (_, index) => 20 - index))
  }, 15_000)

  test('fills the last free place once when two players are pinned at the same moment', async () => {
    const { account } = await signIn('pinned-player-last-place')
    const firstIds = Array.from({ length: MAX_PINNED_PLAYERS - 1 }, (_, index) => index + 1)

    // pinned in parallel so the pool has several connections open, or the two pins below run one after the other
    await Promise.all(firstIds.map((id) => runtime.accounts.pinPlayer(account.id, id)))

    const pins = await Promise.allSettled([
      runtime.accounts.pinPlayer(account.id, 101),
      runtime.accounts.pinPlayer(account.id, 102),
    ])

    const refusals = pins.flatMap((pin) => (pin.status === 'rejected' ? [pin.reason] : []))

    expect(refusals).toEqual([expect.any(InvalidPinnedPlayerError)])
    expect(await runtime.accounts.getPinnedPlayers(account.id)).toHaveLength(MAX_PINNED_PLAYERS)
  }, 15_000)

  test('compacts positions after idempotent unpinning and isolates accounts', async () => {
    const [{ account: first }, { account: second }] = await Promise.all([
      signIn('pinned-player-first'),
      signIn('pinned-player-second'),
    ])

    for (const id of [41, 42, 43]) {
      await runtime.accounts.pinPlayer(first.id, id)
    }

    await runtime.accounts.pinPlayer(second.id, 41)

    await Promise.all(Array.from({ length: 8 }, () => runtime.accounts.unpinPlayer(first.id, 42)))
    const remaining = await runtime.accounts.getPinnedPlayers(first.id)

    expect(remaining.map(({ brawlhallaId, order }) => ({ brawlhallaId, order }))).toEqual([
      { brawlhallaId: 41, order: 0 },
      { brawlhallaId: 43, order: 1 },
    ])

    expect(pinnedIds(await runtime.accounts.getPinnedPlayers(second.id))).toEqual([41])

    expect((await runtime.accounts.reorderPinnedPlayers(first.id, [43, 41])).map(({ order }) => order)).toEqual([0, 1])
  }, 15_000)
})

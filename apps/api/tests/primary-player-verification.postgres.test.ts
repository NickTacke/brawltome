import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { randomUUID } from 'node:crypto'
import {
  accountsModule,
  createAccountsJobs,
  createPostgresAccounts,
  primaryPlayerVerificationContract,
} from '@brawltome/accounts'
import { readProofEffectRows } from '@brawltome/accounts/testing'
import type { TestDatabase } from '@brawltome/foundation/testing'
import { createTestDatabase } from '@brawltome/foundation/testing'
import type { JobDefinition, WorkClass } from '@brawltome/queue'
import { acceptOperation, assertValidJobInput, queueModule } from '@brawltome/queue'
import { runJobOnce } from '@brawltome/queue/testing'
import { createTestDeadLetters, createTestQueue, idleAccounts } from './fixtures/queue'

let database: TestDatabase
let queue: ReturnType<typeof createTestQueue>

beforeAll(async () => {
  database = await createTestDatabase({
    label: 'primary_player_verification',
    modules: [queueModule, accountsModule],
  })

  queue = createTestQueue({ database })
}, 30_000)

afterAll(async () => {
  await database?.drop()
})

type Verify = (attemptId: string) => Promise<void>

// the job the worker runs, with the Steam verification replaced by the given function
function createVerificationJob(verify: Verify): JobDefinition<unknown> {
  const [verification] = createAccountsJobs({
    ...idleAccounts,
    accounts: {
      resolvePrimaryPlayerVerification: async (attemptId) => {
        await verify(attemptId)

        return {} as never
      },
    },
    proofEffects: createPostgresAccounts(database).proofEffects,
  })

  return verification
}

function acceptAttempt(attemptId: string, maxAttempts = 3) {
  return acceptOperation(database, {
    job: primaryPlayerVerificationContract,
    dedupeKey: `primary-player:${attemptId}`,
    operationKey: `primary-player:${attemptId}`,
    workClass: 'interactive',
    payload: { value: attemptId },
    provenance: { source: 'steam-openid', requestedBy: 'integration-test' },
    maxAttempts,
  })
}

describe('primary player verification on the real queue', () => {
  test('verifies the attempt and records one effect', async () => {
    const attemptId = randomUUID()
    const verified: string[] = []

    const job = createVerificationJob(async (attempt) => {
      verified.push(attempt)
    })

    const accepted = await acceptAttempt(attemptId)

    expect(await runJobOnce(queue, job)).toBe('succeeded')

    const state = await queue.inspect(accepted.operationId)

    expect(state.operation).toMatchObject({ kind: 'primary-player-verification', status: 'succeeded' })
    expect(await readProofEffectRows(database, accepted.operationId)).toHaveLength(1)
    expect(verified).toEqual([attemptId])
  })

  test('replays a dead-lettered row under its own kind', async () => {
    const attemptId = randomUUID()
    let shouldFail = true

    const job = createVerificationJob(async () => {
      if (shouldFail) {
        throw new Error('steam lookup failed')
      }
    })

    const accepted = await acceptAttempt(attemptId, 1)

    expect(await runJobOnce(queue, job)).toBe('dead_letter')

    shouldFail = false

    const replayed = await createTestDeadLetters(database).replayDeadLetter({
      operationId: accepted.operationId,
      actorId: 'operator:integration',
      reason: 'steam is back',
    })

    if (replayed.outcome !== 'replayed') {
      throw new Error('expected a dead letter replay')
    }

    expect(await runJobOnce(queue, job)).toBe('succeeded')

    expect((await queue.inspect(replayed.replayOperationId)).operation).toMatchObject({
      kind: 'primary-player-verification',
      status: 'succeeded',
    })

    // a replay keeps the original's effect identity, so its effect is stored under the original operation
    expect(await readProofEffectRows(database, accepted.operationId)).toHaveLength(1)
  })

  test('a second row for one attempt is refused as an effect conflict and writes the account once', async () => {
    const attemptId = randomUUID()
    const operationKey = `primary-player:${attemptId}`
    const resolved = new Set<string>()
    let accountWrites = 0

    // like the accounts module, which leaves an attempt that is no longer pending alone
    const job = createVerificationJob(async (attempt) => {
      if (resolved.has(attempt)) {
        return
      }

      resolved.add(attempt)
      accountWrites += 1
    })

    // the same operation key under another dedupe key, so both rows are accepted
    const accept = (dedupeKey: string) =>
      queue.accept({
        job: primaryPlayerVerificationContract,
        dedupeKey,
        operationKey,
        workClass: 'interactive',
        payload: { value: attemptId },
        provenance: { source: 'steam-openid', requestedBy: 'integration-test' },
        maxAttempts: 3,
      })

    const firstRow = await accept(`${operationKey}:first`)
    const secondRow = await accept(`${operationKey}:second`)

    expect(secondRow.outcome).toBe('accepted')

    expect(await runJobOnce(queue, job)).toBe('succeeded')
    expect(await runJobOnce(queue, job)).toBe('dead_letter')

    const first = await queue.inspect(firstRow.operationId)
    const second = await queue.inspect(secondRow.operationId)

    expect(first.operation).toMatchObject({ status: 'succeeded' })
    expect(await readProofEffectRows(database, firstRow.operationId)).toHaveLength(1)

    expect(second.operation).toMatchObject({
      status: 'dead_letter',
      last_error: {
        code: 'effect_conflict',
        message: 'Operation key belongs to a different effect',
        retryable: false,
      },
    })

    expect(await readProofEffectRows(database, secondRow.operationId)).toHaveLength(0)
    expect(accountWrites).toBe(1)
  })

  test('the kind runs only on the interactive work class with a string value', () => {
    const check = (workClass: WorkClass, payload: Record<string, unknown>) =>
      assertValidJobInput(primaryPlayerVerificationContract, workClass, payload)

    expect(() => check('interactive', { value: 'attempt' })).not.toThrow()
    expect(() => check('maintenance', { value: 'attempt' })).toThrow('work class maintenance')
    expect(() => check('interactive', { value: 42 })).toThrow('proof value must be a string')
    expect(() => check('interactive', {})).toThrow('proof value must be a string')
  })
})

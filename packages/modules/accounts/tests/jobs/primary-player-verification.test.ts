import { describe, expect, test } from 'bun:test'
import type { Lease, OperationFailure, QueueWorker } from '@brawltome/queue'
import { runJobOnce } from '@brawltome/queue/testing'
import type { ProofEffectCommitResult } from '../../db/proof-effects'
import type { ProofEffects } from '../../jobs/primary-player-verification-job'
import { createPrimaryPlayerVerificationJob } from '../../jobs/primary-player-verification-job'

const attemptId = '5f689990-dc60-4d70-bd1c-7b49b89786b7'
const evidenceResolver = { resolve: async () => null }

function verificationLease(): Lease<unknown> {
  return {
    operationId: crypto.randomUUID(),
    effectOperationId: crypto.randomUUID(),
    effectCreatedAt: new Date().toISOString(),
    operationKey: `primary-player:${attemptId}`,
    kind: 'primary-player-verification',
    workClass: 'interactive',
    payload: { value: attemptId },
    provenance: { source: 'steam-openid' },
    leaseOwner: 'worker',
    leaseToken: 1,
    attemptNumber: 1,
    maxAttempts: 3,
    scheduleWindowAt: null,
  }
}

const verifyNothing = async () => {}

function createSpies(effectResult: ProofEffectCommitResult = 'applied') {
  const steps: string[] = []
  const failures: OperationFailure[] = []
  const leases = [verificationLease()]

  const queue = {
    claim: async () => leases.shift() ?? null,
    renew: async () => 'renewed' as const,
    complete: async () => {
      steps.push('complete')

      return 'transitioned' as const
    },
    fail: async (_lease: Lease<unknown>, failure: OperationFailure) => {
      failures.push(failure)

      return 'transitioned' as const
    },
  } as unknown as QueueWorker

  const proofEffects: ProofEffects = {
    commit: async () => {
      steps.push('commit effect')

      return effectResult
    },
  }

  return { queue, proofEffects, steps, failures }
}

function createJob(verify: (attemptId: string, resolver: unknown) => Promise<void>, proofEffects: ProofEffects) {
  return createPrimaryPlayerVerificationJob({
    accounts: {
      resolvePrimaryPlayerVerification: async (attempt, resolver) => {
        await verify(attempt, resolver)

        return {} as never
      },
    },
    createEvidenceResolver: () => evidenceResolver,
    proofEffects,
  })
}

describe('primary player verification job', () => {
  test('runs on the interactive work class and reports the failure code dashboards already read', () => {
    const job = createJob(verifyNothing, createSpies().proofEffects)

    expect(job.kind).toBe('primary-player-verification')
    expect(job.workClasses).toEqual(['interactive'])
    expect(job.failureCode).toBe('proof_execution_failed')
  })

  test('verifies the attempt with the resolver of this lease, then commits its effect and completes', async () => {
    const verified: Array<[string, unknown]> = []
    const { queue, proofEffects, steps } = createSpies()

    const job = createJob(async (attempt, resolver) => {
      verified.push([attempt, resolver])
      steps.push('verify')
    }, proofEffects)

    expect(await runJobOnce(queue, job)).toBe('succeeded')
    expect(verified).toEqual([[attemptId, evidenceResolver]])
    expect(steps).toEqual(['verify', 'commit effect', 'complete'])
  })

  test('fails with proof_execution_failed when verification throws', async () => {
    const { queue, proofEffects, failures, steps } = createSpies()

    const job = createJob(async () => {
      throw new Error('steam lookup failed')
    }, proofEffects)

    await runJobOnce(queue, job)

    expect(failures.map(({ code }) => code)).toEqual(['proof_execution_failed'])
    expect(steps).toEqual([])
  })

  test('dead-letters without retrying when the operation key belongs to a different effect', async () => {
    const { queue, proofEffects, failures } = createSpies('effect-conflict')

    expect(await runJobOnce(queue, createJob(verifyNothing, proofEffects))).toBe('dead_letter')

    expect(failures).toEqual([
      { code: 'effect_conflict', message: 'Operation key belongs to a different effect', retryable: false },
    ])
  })

  test('reports a lost lease when the effect write was fenced', async () => {
    const { queue, proofEffects } = createSpies('lease-lost')

    expect(await runJobOnce(queue, createJob(verifyNothing, proofEffects))).toBe('lease_lost')
  })
})

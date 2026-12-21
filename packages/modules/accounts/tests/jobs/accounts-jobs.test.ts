import { describe, expect, test } from 'bun:test'
import type { JobDefinition, Lease } from '@brawltome/queue'
import { workClasses } from '@brawltome/queue'
import { proofEffectState } from '../../db/proof-effects'
import type { AccountsJobDependencies } from '../../jobs/accounts-jobs'
import { createAccountsJobs } from '../../jobs/accounts-jobs'

const evidenceResolver = { resolve: async () => null }

const idleDependencies: AccountsJobDependencies = {
  accounts: { resolvePrimaryPlayerVerification: async () => ({}) as never },
  createEvidenceResolver: () => evidenceResolver,
}

function jobOfKind(jobs: Array<JobDefinition<unknown>>, kind: string): JobDefinition<unknown> {
  const job = jobs.find((candidate) => candidate.kind === kind)

  if (!job) {
    throw new Error(`accounts has no job for ${kind}`)
  }

  return job
}

function proofLease(operationKey: string): Lease<unknown> {
  return {
    operationId: 'operation',
    effectOperationId: 'effect',
    effectCreatedAt: new Date(0).toISOString(),
    operationKey,
    kind: 'proof',
    workClass: 'interactive',
    payload: { value: 'attempt' },
    provenance: { source: 'test' },
    leaseOwner: 'worker',
    leaseToken: 1,
    attemptNumber: 1,
    maxAttempts: 3,
    scheduleWindowAt: null,
  }
}

function createProofQueueSpy() {
  const steps: string[] = []

  const queue = {
    commitProofEffect: async () => {
      steps.push('commit effect')

      return 'applied'
    },
    complete: async () => {
      steps.push('complete')

      return 'transitioned'
    },
  }

  return { queue, steps }
}

describe('createAccountsJobs', () => {
  test('builds the primary player verification and proof jobs', () => {
    const jobs = createAccountsJobs(idleDependencies)

    expect(jobs.map((job) => job.kind)).toEqual(['primary-player-verification', 'proof'])
  })

  test('a plain proof commits its effect without verifying a primary player', async () => {
    const verifiedAttempts: string[] = []

    const jobs = createAccountsJobs({
      createEvidenceResolver: () => evidenceResolver,
      accounts: {
        resolvePrimaryPlayerVerification: async (attemptId) => {
          verifiedAttempts.push(attemptId)

          return {} as never
        },
      },
    })

    const { queue, steps } = createProofQueueSpy()

    expect(await jobOfKind(jobs, 'proof').run(proofLease('proof:plain'), { queue } as never)).toBe('succeeded')
    expect(verifiedAttempts).toEqual([])
    expect(steps).toEqual(['commit effect', 'complete'])
  })

  test('a proof with a primary-player key verifies the attempt before committing its effect', async () => {
    const { queue, steps } = createProofQueueSpy()
    const resolvedWith: unknown[] = []

    const jobs = createAccountsJobs({
      createEvidenceResolver: () => evidenceResolver,
      accounts: {
        resolvePrimaryPlayerVerification: async (attemptId, resolver) => {
          steps.push(`verify ${attemptId}`)
          resolvedWith.push(resolver)

          return {} as never
        },
      },
    })

    const outcome = await jobOfKind(jobs, 'proof').run(proofLease('primary-player:attempt'), { queue } as never)

    expect(outcome).toBe('succeeded')
    expect(steps).toEqual(['verify attempt', 'commit effect', 'complete'])
    expect(resolvedWith).toEqual([evidenceResolver])
  })

  test('both kinds run the Steam verification', async () => {
    const leasesWithResolvers: Array<[string, unknown]> = []

    const accounts: AccountsJobDependencies = {
      accounts: {
        resolvePrimaryPlayerVerification: async (attemptId, resolver) => {
          leasesWithResolvers.push([attemptId, resolver])

          return {} as never
        },
      },
      createEvidenceResolver: () => evidenceResolver,
    }

    const jobs = createAccountsJobs(accounts)

    const proofKey = proofLease('primary-player:attempt')
    const verificationLease = { ...proofKey, kind: 'primary-player-verification' }

    const proofQueue = createProofQueueSpy()
    const verificationQueue = createProofQueueSpy()

    await jobOfKind(jobs, 'proof').run(proofKey, { queue: proofQueue.queue } as never)

    await jobOfKind(jobs, 'primary-player-verification').run(verificationLease, {
      queue: verificationQueue.queue,
    } as never)

    expect(leasesWithResolvers).toEqual([
      ['attempt', evidenceResolver],
      ['attempt', evidenceResolver],
    ])

    expect(proofQueue.steps).toEqual(['commit effect', 'complete'])
    expect(verificationQueue.steps).toEqual(['commit effect', 'complete'])
  })

  test('the proof job reads the proof effect table on an expired lease', async () => {
    const jobs = createAccountsJobs(idleDependencies)
    const proof = jobOfKind(jobs, 'proof')

    expect(proof.workClasses).toEqual(workClasses)
    expect(proof.failureCode).toBe('proof_execution_failed')
    expect(proof.effectState).toBe(proofEffectState)
    expect(jobOfKind(jobs, 'primary-player-verification').effectState).toBe(proofEffectState)
  })
})

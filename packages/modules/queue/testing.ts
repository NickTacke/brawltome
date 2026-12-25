import { randomUUID } from 'node:crypto'
import type { Database } from '@brawltome/foundation'
import { reserveForAdmission } from './db/reserve-operation'
import type { AttemptOutcome, JobContract, JobDefinition, Lease, QueueWorker } from './jobs/job-definition'
import type { RunOneJobOptions } from './jobs/run-one-job'
import { runClaimedJob } from './jobs/run-one-job'
import type { AdmissionConfig, OperationFailure, WorkClass } from './model'
import { workClasses } from './model'

const testWorkerId = 'test-worker'

export const testAdmission: AdmissionConfig = {
  totalConcurrency: 12,
  interactiveReservation: 1,
  classConcurrency: {
    interactive: 2,
    'primary-monitoring': 2,
    leaderboard: 2,
    'global-statistics': 2,
    projection: 2,
    maintenance: 2,
  },
  backgroundWeights: {
    'primary-monitoring': 1,
    leaderboard: 1,
    'global-statistics': 1,
    projection: 1,
    maintenance: 1,
  },
}

export type TestJobPayload = { value: string }

function parseTestJobPayload(value: unknown): TestJobPayload {
  if (typeof value !== 'object' || value === null || !('value' in value) || typeof value.value !== 'string') {
    throw new Error('test job value must be a string')
  }

  return { value: value.value }
}

// a job no module owns, for tests about the queue itself
export function createTestJobContract(
  kind: string,
  allowedWorkClasses: readonly WorkClass[] = workClasses,
): JobContract<TestJobPayload> {
  return { kind, workClasses: allowedWorkClasses, parsePayload: parseTestJobPayload }
}

export const testJobContract = createTestJobContract('test-job')

// the old proof kind, which no module owns any more; tests use it as a scheduled job that writes one fenced effect row
export const proofTestContract: JobContract<TestJobPayload> = { ...createTestJobContract('proof'), scheduled: true }

// a kind other modules own, for queue tests that can't import those modules and don't care about the payload
export function createPassthroughJobContract(kind: string): JobContract<unknown> {
  return { kind, workClasses, parsePayload: (value) => value }
}

export function requireLease(lease: Lease<unknown> | null): Lease<unknown> {
  if (!lease) {
    throw new Error('Expected an operation lease')
  }

  return lease
}

// claims the next operation of the job's kind and runs that job on it, in place of the worker's dispatch
export async function runJobOnce<Payload>(
  queue: QueueWorker,
  job: JobDefinition<Payload>,
  options: Partial<RunOneJobOptions> = {},
): Promise<AttemptOutcome> {
  const resolved: RunOneJobOptions = { leaseMs: 30_000, retryDelayMs: 1_000, admission: testAdmission, ...options }
  const claimed = await queue.claim(testWorkerId, resolved.leaseMs, resolved.admission, job.kind)

  if (!claimed) {
    throw new Error(`run job once for kind ${job.kind}: no operation was due`)
  }

  return runClaimedJob(queue, claimed, job, resolved)
}

// a proof operation that waits for admission, for tests that a module leaves operations of other kinds alone
export async function reserveProofOperation(database: Database) {
  const key = randomUUID()

  const reserved = await reserveForAdmission(database, {
    job: proofTestContract,
    dedupeKey: `proof:${key}`,
    operationKey: `proof:${key}`,
    workClass: 'interactive',
    payload: { value: 'proof' },
    provenance: { source: 'integration-test' },
    maxAttempts: 3,
    reservationTtlSeconds: 30,
  })

  if (reserved.outcome !== 'reserved') {
    throw new Error('expected a proof reservation')
  }

  return reserved
}

// a queue that hands out this lease and keeps what the job did with it, for tests that need no database
export function createQueueSpy(lease: Lease<unknown>, overrides: Partial<QueueWorker> = {}) {
  const committed: string[] = []
  const deferred: Array<{ failure: OperationFailure; retryDelayMs: number }> = []
  const failed: Array<{ failure: OperationFailure; retryDelayMs: number }> = []
  let completions = 0

  const queue: QueueWorker = {
    claim: async () => lease,
    renew: async () => 'renewed',
    renewWithAuthority: async () => ({ outcome: 'renewed', leaseExpiresAt: new Date(Date.now() + 60_000) }),
    beginInteractiveSection: async () => 'execute',
    commitInteractiveSection: async (_lease, section) => {
      committed.push(section)

      return 'transitioned'
    },
    complete: async () => {
      completions++

      return 'transitioned'
    },
    defer: async (_lease, failure, retryDelayMs) => {
      deferred.push({ failure, retryDelayMs })

      return 'transitioned'
    },
    fail: async (_lease, failure, retryDelayMs) => {
      failed.push({ failure, retryDelayMs })

      return 'transitioned'
    },
    retryAppliedEffect: async () => {
      throw new Error('this job was not expected to retry an applied effect')
    },
    ...overrides,
  }

  return { queue, committed, deferred, failed, completions: () => completions }
}

import type { TransactionSql } from '@brawltome/foundation'
import type { Transaction } from '../db/transaction'
import type { AppliedEffectFailure, FailureDecision } from '../domain/failure-decision'
import type { SourceDomain } from '../domain/job-errors'
import type {
  AdmissionConfig,
  FencedResult,
  LeaseAuthorityResult,
  OperationFailure,
  OperationProvenance,
  RenewResult,
  SectionCheckpointResult,
  TransitionResult,
  WorkClass,
} from '../model'

export type EffectState = 'none' | 'applied' | 'acknowledged'

export type AttemptOutcome = 'succeeded' | 'retry' | 'dead_letter' | 'lease_lost'

export type Lease<Payload> = {
  operationId: string
  effectOperationId: string
  effectCreatedAt: string
  operationKey: string
  provenance: OperationProvenance
  leaseOwner: string
  leaseToken: number
  attemptNumber: number
  maxAttempts: number
  scheduleWindowAt: string | null
  kind: string
  workClass: WorkClass
  payload: Payload
}

export type LeaseWatcher = {
  renewed(leaseExpiresAt: Date): Promise<void>
  lost(): Promise<void>
}

// jobs hold a Lease of their own payload; the queue only reads the lease's identity and fence
export type LeaseOperations = {
  commitProofEffect(lease: Lease<{ value: string }>): Promise<FencedResult>
  renew(lease: Lease<unknown>, leaseMs: number): Promise<RenewResult>
  renewWithAuthority(lease: Lease<unknown>, leaseMs: number): Promise<LeaseAuthorityResult>
  beginInteractiveSection(lease: Lease<unknown>, section: string): Promise<SectionCheckpointResult>
  commitInteractiveSection(lease: Lease<unknown>, section: string): Promise<TransitionResult>
  retryAppliedEffect(
    lease: Lease<unknown>,
    failure: AppliedEffectFailure,
    retryDelayMs: number,
  ): Promise<TransitionResult>
  defer(lease: Lease<unknown>, failure: OperationFailure, retryDelayMs: number): Promise<TransitionResult>
  complete(lease: Lease<unknown>): Promise<TransitionResult>
  fail(lease: Lease<unknown>, failure: OperationFailure, retryDelayMs: number): Promise<TransitionResult>
}

export type QueueWorker = LeaseOperations & {
  claim(workerId: string, leaseMs: number, admission: AdmissionConfig, kind?: string): Promise<Lease<unknown> | null>
}

export type SourceAdmitter = (domain: SourceDomain) => Promise<void>

// the part of request-admission the dispatcher calls; declaring the module as a dependency would force every test
// that loads this one alone to migrate it too
export type SourceAdmissionPort = {
  admitSource(input: {
    domain: SourceDomain
    reservationKey: string
    units: number
    caller?: 'on-demand' | 'background'
  }): Promise<{ outcome: 'admitted' } | { outcome: 'rate-limited'; retryAfterSeconds: number }>
  pauseSource(domain: SourceDomain, retryAfterSeconds: number): Promise<void>
}

export type JobTools = {
  queue: LeaseOperations
  leaseMs: number
  retryDelayMs: number
  // aborts when the lease is lost
  signal: AbortSignal
  createSourceAdmitter(section: string): SourceAdmitter
  watchLease(watcher: LeaseWatcher): () => void
}

// returns the effect operation ids among these whose effect is applied; the job's owner keeps the effect table
export type AppliedEffectsReader = (
  transaction: Transaction,
  effectOperationIds: readonly string[],
) => Promise<ReadonlySet<string>>

// what writers and claim need to know about a job, free of the collaborators only the worker has
export type JobContract<Payload> = {
  kind: string
  workClasses: readonly WorkClass[]
  // throws when the value can't be this job's payload; given the work class for jobs whose payload shape depends on it
  parsePayload(value: unknown, workClass: WorkClass): Payload
  // days a succeeded operation of this kind is kept before the retention planner deletes it; absent keeps it forever
  keepSucceededDays?: number
  reservesAdmission?: true
  // runs on a schedule, so telemetry reports its schedule lateness
  scheduled?: true
  // the background groups a payload's cohort field may name; telemetry splits the kind's dead letters by them
  cohorts?: readonly string[]
  // a schedule of this kind keeps one active run, deduped as schedule:<id>:<key>; live rows hold the key, so never
  // change it
  activeScheduleKey?: string
  // a due window of a schedule of this kind starts no run when a succeeded run on the same resource committed all
  // these sections since the window came due; the occurrence points at that run instead
  satisfiedBySections?: readonly string[]
  // a due window of a schedule of this kind supersedes the schedule's queued or running runs that have no applied
  // effect; runs inside the materialize transaction, after those runs' rows are locked
  readAppliedEffects?: AppliedEffectsReader
}

export type JobDefinition<Payload> = JobContract<Payload> & {
  failureCode: string
  run(lease: Lease<Payload>, tools: JobTools): Promise<AttemptOutcome>
  // reads inside claim's transaction when a lease has expired
  effectState?(
    transaction: TransactionSql,
    lease: Pick<Lease<Payload>, 'operationId' | 'effectOperationId' | 'payload'>,
  ): Promise<EffectState>
  // held for the rest of claim's transaction, on every claim of this kind
  claimLockKey?(effectOperationId: string): string
  decideFailure?(error: unknown, lease: Lease<Payload>): Promise<FailureDecision | null>
}

export function defineJob<Payload>(definition: JobDefinition<Payload>): JobDefinition<Payload> {
  return definition
}

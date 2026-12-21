import type { JobContract } from './jobs/job-definition'

export const workClasses = [
  'interactive',
  'primary-monitoring',
  'leaderboard',
  'global-statistics',
  'projection',
  'maintenance',
] as const

export type WorkClass = (typeof workClasses)[number]

export const backgroundWorkClasses = [
  'primary-monitoring',
  'leaderboard',
  'global-statistics',
  'projection',
  'maintenance',
] as const satisfies readonly WorkClass[]

export type BackgroundWorkClass = (typeof backgroundWorkClasses)[number]

// four attempts with the worker's exponential retry backoff span roughly 2s + 6s + 15s, so a brief upstream
// outage is ridden out while the profile page is still waiting for the refresh
export const interactiveRefreshMaxAttempts = 4

export type OperationProvenance = {
  source: string
  requestedBy?: string
}

export type AdmissionConfig = {
  totalConcurrency: number
  interactiveReservation: number
  classConcurrency: Record<WorkClass, number>
  backgroundWeights: Record<BackgroundWorkClass, number>
}

export const statisticsCollectionKinds = ['statistics-ranked-collection', 'statistics-lifetime-collection'] as const
export type StatisticsCollectionKind = (typeof statisticsCollectionKinds)[number]
export type StatisticsCollectionPayload = { cohortId: string; brawlhallaId: number }
export type StatisticsPublicationKind = 'statistics-publication'
export type StatisticsPublicationPayload = { generationId: string; product: 'ranked' | 'lifetime' }
export type StatisticsLegendMetaPublicationKind = 'statistics-legend-meta-publication'
export type StatisticsLegendMetaPublicationPayload = { generationId: string }

export type PlayerNameVerificationPayload = { brawlhallaId: number; playerName: string }

export type AcceptOperationResult = {
  outcome: 'accepted' | 'already-active'
  operationId: string
}

export type CreateSchedule = {
  job: JobContract<unknown>
  scheduleKey: string
  operationKeyPrefix: string
  workClass: WorkClass
  intervalMs: number
  firstDueAt: string
  payload: unknown
  provenance: OperationProvenance
  maxAttempts?: number
}

export type CreateScheduleResult = {
  outcome: 'created' | 'already-exists' | 'reconciled'
  scheduleId: string
}

export type MaterializeSchedulesResult = {
  occurrencesCreated: number
  occurrences: Array<{
    scheduleId: string
    occurrenceId: string
    operationId: string
    kind: string
    workClass: WorkClass
    latenessMs: number
    missedWindowCount: number
  }>
}

// admission rejections reuse the dead_letter status but are expected outcomes, not failed work
export const admissionRejectionCodes = ['actor_rate_limited', 'admission_reservation_expired'] as const
export type DeadLetterReason = 'execution' | 'admission_rejected'

export type OperationsTelemetrySnapshot = {
  observedAt: string
  oldestPending: Array<{ workClass: WorkClass; ageMs: number }>
  deadLetters: Array<{
    workClass: WorkClass
    kind: string
    reason: DeadLetterReason
    // one of the kind's contract cohorts, or 'none'
    cohort: string
    count: number
  }>
  scheduleLateness: Array<{ kind: string; latenessMs: number }>
}

export type ReserveInteractiveRefreshResult =
  | { outcome: 'reserved'; operationId: string; reservationToken: string }
  | { outcome: 'already-active'; operationId: string }

export type OperationFailure = {
  code: string
  message: string
  retryable: boolean
}

export type FencedResult = 'applied' | 'already-applied' | 'effect-conflict' | 'lease-lost'
export type SectionCheckpointResult = 'execute' | 'already-applied' | 'lease-lost'
export type TransitionResult = 'transitioned' | 'lease-lost'
export type RenewResult = 'renewed' | 'lease-lost'
export type LeaseAuthorityResult = { outcome: 'renewed'; leaseExpiresAt: Date } | { outcome: 'lease-lost' }

export type DeadLetterDisposition = 'replayed' | 'discarded'

export type DeadLetterListItem = {
  operationId: string
  // any string a row holds, including a kind this release has no job for
  kind: string
  operationKey: string
  workClass: WorkClass
  provenance: OperationProvenance
  attemptCount: number
  maxAttempts: number
  lastError: OperationFailure | null
  deadLetteredAt: string
  disposition: DeadLetterDisposition | null
}

export type ListDeadLettersInput = {
  limit?: number
  cursor?: string
}

export type DeadLetterPage = {
  items: DeadLetterListItem[]
  nextCursor: string | null
}

export type DeadLetterAuditAction = {
  actionId: string
  targetOperationId: string
  disposition: DeadLetterDisposition
  actorId: string
  reason: string
  occurredAt: string
  replayOperationId: string | null
}

export type DeadLetterInspection = {
  operation: DeadLetterListItem & {
    dedupeKey: string
    // stored json as it is, since a dead letter may hold a payload its job no longer parses
    payload: unknown
    payloadVersion: number
    replayedFromOperationId: string | null
  }
  attempts: Array<{
    attemptNumber: number
    leaseToken: number
    leaseOwner: string
    startedAt: string
    finishedAt: string | null
    outcome: 'succeeded' | 'retry' | 'dead_letter' | 'lease_expired' | null
    error: OperationFailure | null
  }>
  proofEffects: Array<{
    operationKey: string
    effectValue: { value: string }
    createdAt: string
  }>
  interactiveEffects: Array<{
    section: 'ranked' | 'stats' | 'profile' | 'roster'
    leaseToken: number
    completedAt: string
  }>
  leaderboardEffects: Array<{
    operationKey: string
    leaseToken: number
    createdAt: string
  }>
  statisticsEffects: Array<{
    operationKey: string
    kind: StatisticsCollectionKind
    leaseToken: number
    createdAt: string
  }>
  statisticsPublicationEffects: Array<{
    operationKey: string
    leaseToken: number
    createdAt: string
  }>
  schedule: {
    scheduleId: string
    scheduleKey: string
    firstWindowNumber: number
    lastWindowNumber: number
    windowDueAt: string
    materializedAt: string
    latenessMs: number
    missedWindowCount: number
    catchUp: boolean
  } | null
  auditActions: DeadLetterAuditAction[]
}

export type DeadLetterDispositionInput = {
  operationId: string
  actorId: string
  reason: string
}

export type DeadLetterDispositionResult =
  | { outcome: 'replayed'; disposition: 'replayed'; actionId: string; replayOperationId: string }
  | { outcome: 'discarded'; disposition: 'discarded'; actionId: string; replayOperationId: null }
  | {
      outcome: 'already-disposed'
      disposition: 'replayed'
      actionId: string
      replayOperationId: string
    }
  | {
      outcome: 'already-disposed'
      disposition: 'discarded'
      actionId: string
      replayOperationId: null
    }
  | { outcome: 'not-found'; disposition: null; actionId: null; replayOperationId: null }

export interface DeadLetterOperations {
  listDeadLetters(input?: ListDeadLettersInput): Promise<DeadLetterPage>
  inspectDeadLetter(operationId: string): Promise<DeadLetterInspection | null>
  replayDeadLetter(input: DeadLetterDispositionInput): Promise<DeadLetterDispositionResult>
  discardDeadLetter(input: DeadLetterDispositionInput): Promise<DeadLetterDispositionResult>
}

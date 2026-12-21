import type { RankedMode } from '@brawltome/game-data/ranked'
import { rankedRegions } from '@brawltome/game-data/ranked'
import { isIntegerBetween, isOneOf, isRecord, readPayloadObject } from './domain/payload-fields'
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

export const minLeaderboardIntervalMs = 60_000
export const maxLeaderboardIntervalMs = 24 * 60 * 60 * 1000
export const maxLeaderboardPageDepth = 20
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

export const leaderboardOperationKinds = [
  'leaderboard-1v1',
  'leaderboard-2v2',
  'leaderboard-solo-2v2',
  'leaderboard-3v3',
] as const
export type LeaderboardOperationKind = (typeof leaderboardOperationKinds)[number]

export const discoveryProjectionKinds = ['player-discovery-projection', 'clan-discovery-projection'] as const
export type DiscoveryProjectionKind = (typeof discoveryProjectionKinds)[number]

export const statisticsCollectionKinds = ['statistics-ranked-collection', 'statistics-lifetime-collection'] as const
export type StatisticsCollectionKind = (typeof statisticsCollectionKinds)[number]
export type StatisticsCollectionPayload = { cohortId: string; brawlhallaId: number }
export type StatisticsPublicationKind = 'statistics-publication'
export type StatisticsPublicationPayload = { generationId: string; product: 'ranked' | 'lifetime' }
export type StatisticsLegendMetaPublicationKind = 'statistics-legend-meta-publication'
export type StatisticsLegendMetaPublicationPayload = { generationId: string }

export type LeaderboardOperationPayload = {
  pageDepth: number
  intervalMs: number
}

export function validateLeaderboardOperationPayload(value: unknown): LeaderboardOperationPayload {
  const { pageDepth, intervalMs } = readPayloadObject(value, 'leaderboard')

  if (!isIntegerBetween(pageDepth, 1, maxLeaderboardPageDepth)) {
    throw new Error(`leaderboard pageDepth must be an integer between 1 and ${maxLeaderboardPageDepth}`)
  }

  if (!isIntegerBetween(intervalMs, minLeaderboardIntervalMs, maxLeaderboardIntervalMs)) {
    throw new Error(
      `leaderboard intervalMs must be an integer between ${minLeaderboardIntervalMs} and ${maxLeaderboardIntervalMs}`,
    )
  }

  return { pageDepth, intervalMs }
}

// reads every page of one region's V1 leaderboards to keep every ranked player's standing current
export const leaderboardDeepCrawlKind = 'leaderboard-deep-crawl'
export const leaderboardDeepCrawlRegions = rankedRegions
export const minLeaderboardDeepCrawlIntervalMs = 60 * 60 * 1000
export const maxLeaderboardDeepCrawlIntervalMs = 24 * 60 * 60 * 1000

export type LeaderboardDeepCrawlRegion = (typeof leaderboardDeepCrawlRegions)[number]
// only the modes whose standings feed player profiles, 3v3 is not crawled
export const leaderboardDeepCrawlModes = ['1v1', 'solo2v2', '2v2'] as const satisfies readonly RankedMode[]
export type LeaderboardDeepCrawlMode = (typeof leaderboardDeepCrawlModes)[number]
// a payload without a mode is a 1v1 crawl, as the original schedules were
export type LeaderboardDeepCrawlPayload = {
  mode?: LeaderboardDeepCrawlMode
  region: LeaderboardDeepCrawlRegion
  intervalMs: number
}

export function validateLeaderboardDeepCrawlPayload(value: unknown): LeaderboardDeepCrawlPayload {
  const payload = readPayloadObject(value, 'leaderboard deep crawl')
  const { mode, region, intervalMs } = payload

  if (!isOneOf(region, leaderboardDeepCrawlRegions)) {
    throw new Error('leaderboard deep crawl region is not a regional leaderboard scope')
  }

  if (!isIntegerBetween(intervalMs, minLeaderboardDeepCrawlIntervalMs, maxLeaderboardDeepCrawlIntervalMs)) {
    throw new Error(
      `leaderboard deep crawl intervalMs must be an integer between ${minLeaderboardDeepCrawlIntervalMs} and ${maxLeaderboardDeepCrawlIntervalMs}`,
    )
  }

  if (mode === undefined) {
    assertFieldCount(payload, 2)

    return { region, intervalMs }
  }

  if (!isOneOf(mode, leaderboardDeepCrawlModes)) {
    throw new Error('leaderboard deep crawl mode must be 1v1, solo2v2, or 2v2')
  }

  assertFieldCount(payload, 3)

  return { mode, region, intervalMs }
}

function assertFieldCount(payload: Record<string, unknown>, count: number): void {
  if (Object.keys(payload).length !== count) {
    throw new Error('leaderboard deep crawl payload has unexpected fields')
  }
}

export const rankingRetentionKind = 'ranking-retention'
export const minRankingRetentionHours = 24
export const maxRankingRetentionHours = 365 * 24
export const maxRankingRetentionBatch = 200

export type RankingRetentionPayload = {
  retentionHours: number
  maxGenerations: number
}

export function validateRankingRetentionPayload(value: unknown): RankingRetentionPayload {
  const payload = readPayloadObject(value, 'ranking retention')
  const { retentionHours, maxGenerations } = payload

  if (!isIntegerBetween(retentionHours, minRankingRetentionHours, maxRankingRetentionHours)) {
    throw new Error(
      `ranking retention retentionHours must be an integer between ${minRankingRetentionHours} and ${maxRankingRetentionHours}`,
    )
  }

  if (!isIntegerBetween(maxGenerations, 1, maxRankingRetentionBatch)) {
    throw new Error(`ranking retention maxGenerations must be an integer between 1 and ${maxRankingRetentionBatch}`)
  }

  if (Object.keys(payload).length !== 2) {
    throw new Error('ranking retention payload has unexpected fields')
  }

  return { retentionHours, maxGenerations }
}

// stores every stored clan's guild points once a week; the week comes from the schedule window, so it has no payload
export const clanWeeklySnapshotKind = 'clan-weekly-snapshot'
export type ClanWeeklySnapshotPayload = Record<string, never>

export type PlayerNameVerificationPayload = { brawlhallaId: number; playerName: string }

export type AcceptOperationResult = {
  outcome: 'accepted' | 'already-active'
  operationId: string
}

export type CreateLeaderboardSchedule = {
  kind: LeaderboardOperationKind
  scheduleKey: string
  operationKeyPrefix: string
  workClass: 'leaderboard'
  intervalMs: number
  firstDueAt: string
  payload: LeaderboardOperationPayload
  provenance: OperationProvenance
  maxAttempts?: number
}

export type CreateRankingRetentionSchedule = {
  kind: typeof rankingRetentionKind
  scheduleKey: string
  operationKeyPrefix: string
  workClass: 'maintenance'
  intervalMs: number
  firstDueAt: string
  payload: RankingRetentionPayload
  provenance: OperationProvenance
  maxAttempts?: number
}

export type CreateClanWeeklySnapshotSchedule = {
  kind: typeof clanWeeklySnapshotKind
  scheduleKey: string
  operationKeyPrefix: string
  workClass: 'maintenance'
  intervalMs: number
  firstDueAt: string
  payload: ClanWeeklySnapshotPayload
  provenance: OperationProvenance
  maxAttempts?: number
}

export type CreateLeaderboardDeepCrawlSchedule = {
  kind: typeof leaderboardDeepCrawlKind
  scheduleKey: string
  operationKeyPrefix: string
  workClass: 'leaderboard'
  intervalMs: number
  firstDueAt: string
  payload: LeaderboardDeepCrawlPayload
  provenance: OperationProvenance
  maxAttempts?: number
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
    cohort: OperationCohort
    count: number
  }>
  scheduleLateness: Array<{ kind: string; latenessMs: number }>
}

// published by refresh-operations/0026 whenever a player refresh reaches a terminal status
export const playerRefreshSettledChannel = 'refresh_operations_player_refresh_settled'

export type PlayerRefreshSettled = {
  operationId: string
  brawlhallaId: number
  status: 'succeeded' | 'dead_letter'
}

export function parsePlayerRefreshSettled(payload: string): PlayerRefreshSettled | null {
  let value: unknown

  try {
    value = JSON.parse(payload)
  } catch {
    return null
  }

  if (!isRecord(value)) {
    return null
  }

  const { operationId, brawlhallaId, status } = value

  if (typeof operationId !== 'string' || operationId.length === 0 || operationId.length > 64) {
    return null
  }

  if (typeof brawlhallaId !== 'number' || !Number.isSafeInteger(brawlhallaId) || brawlhallaId < 1) {
    return null
  }

  if (status !== 'succeeded' && status !== 'dead_letter') {
    return null
  }

  return { operationId, brawlhallaId, status }
}

export type ReserveInteractiveRefreshResult =
  | { outcome: 'reserved'; operationId: string; reservationToken: string }
  | { outcome: 'already-active'; operationId: string }

// background refreshes that keep recently viewed players fresh; they share the primary-monitoring work class but
// belong to no account assignment
export const recentlyViewedCohort = 'recently-viewed' as const

// background refreshes that keep the ranked profiles of high-rated leaderboard players fresh. they fetch the ranked
// section only, one V0 call each, and share the primary-monitoring work class like the recently viewed cohort
export const rankedCoverageCohort = 'ranked-coverage' as const

// the background group an operation's payload names, as telemetry labels it; work outside a cohort is 'none'
export const operationCohorts = ['none', recentlyViewedCohort, rankedCoverageCohort] as const
export type OperationCohort = (typeof operationCohorts)[number]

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

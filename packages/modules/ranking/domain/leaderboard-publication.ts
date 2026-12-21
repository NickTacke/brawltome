import type { LeaderboardOperationKind } from './leaderboard-operation'
import type { LeaderboardMode, RegionalLeaderboardScope } from './leaderboard-source'

export type LeaderboardScope = 'all' | RegionalLeaderboardScope

export type PublishedLeaderboardContestant = { brawlhallaId: number; name: string }
export type PublishedLeaderboardIdentity =
  | { type: 'one-vs-one-player'; player: PublishedLeaderboardContestant }
  | {
      type: 'fixed-two-vs-two-team'
      players: readonly [PublishedLeaderboardContestant, PublishedLeaderboardContestant]
    }
  | { type: 'solo-two-vs-two-player'; player: PublishedLeaderboardContestant }
  | { type: 'three-vs-three-player'; player: PublishedLeaderboardContestant }

export type PublishedLeaderboardRow = {
  standing: number
  sourceRank: number
  identity: PublishedLeaderboardIdentity
  region: RegionalLeaderboardScope
  rating: number
  peakRating: number
  wins: number
  losses: number
  tier: string | null
}

export type LeaderboardGenerationCandidate = {
  mode: LeaderboardMode
  operationKey: string
  observedAt: Date
  scheduleWindowAt: Date
  expectedNextPublicationAt: Date
  pageDepth: number
  scopePageDepths?: Partial<Record<LeaderboardScope, number>>
  // regions whose rows on the global board come from an earlier scan, because this one couldn't collect them
  staleRegions?: readonly RegionalLeaderboardScope[]
  snapshots: ReadonlyMap<LeaderboardScope, readonly PublishedLeaderboardRow[]>
}

export type PublishedRegionalBoard = {
  operationKey: string
  rows: readonly PublishedLeaderboardRow[]
}

export type RankingPublicationAuthorization = {
  operationId: string
  effectOperationId?: string
  operationKey: string
  operationKind: LeaderboardOperationKind
  leaseOwner: string
  leaseToken: number
  scheduleWindowAt: string | null
}

export type PublicationResult = 'published' | 'already-published' | 'effect-conflict' | 'lease-lost'

export type RankingPublicationStore = {
  readLatestRegionalBoards(
    mode: LeaderboardMode,
  ): Promise<ReadonlyMap<RegionalLeaderboardScope, PublishedRegionalBoard>>
  // publishes as soon as the region is collected, without closing the window
  publishRegion(
    authorization: RankingPublicationAuthorization,
    candidate: LeaderboardGenerationCandidate,
  ): Promise<PublicationResult>
  // also records the window's effect, which closes the window
  publishGeneration(
    authorization: RankingPublicationAuthorization,
    candidate: LeaderboardGenerationCandidate,
  ): Promise<PublicationResult>
  recordCollectionFailure(
    authorization: RankingPublicationAuthorization,
    failure: { mode: LeaderboardMode; scope: LeaderboardScope; checkedAt: Date; code: string; message: string },
  ): Promise<'recorded' | 'lease-lost'>
}

export class LeaderboardCandidateError extends Error {
  readonly code = 'leaderboard_candidate_invalid'

  constructor(
    message: string,
    readonly retryable = false,
  ) {
    super(message)
    this.name = 'LeaderboardCandidateError'
  }
}

export class LeaderboardLeaseLostError extends Error {
  readonly code = 'leaderboard_lease_lost'
  readonly retryable = true

  constructor() {
    super('Leaderboard publication lease was lost')
    this.name = 'LeaderboardLeaseLostError'
  }
}

export class LeaderboardEffectConflictError extends Error {
  readonly code = 'leaderboard_effect_conflict'
  readonly retryable = false

  constructor() {
    super('Leaderboard operation key belongs to a different durable effect')
    this.name = 'LeaderboardEffectConflictError'
  }
}

export function regionPublicationKey(operationKey: string, region: RegionalLeaderboardScope): string {
  return `${operationKey}:${region}`
}

import type { RankedMode, RankedRegion } from '@brawltome/game-data/ranked'
import { rankedModes, rankedRegions } from '@brawltome/game-data/ranked'

export const regionalLeaderboardScopes = rankedRegions
export type RegionalLeaderboardScope = RankedRegion

export const leaderboardModes = rankedModes
export type LeaderboardMode = RankedMode

export const leaderboardSourcePageSize = 50

export type SourcePlayer = { id: number; username: string }
export type SourceLeaderboardIdentity =
  | { type: 'one-vs-one-player'; player: SourcePlayer }
  | { type: 'fixed-two-vs-two-team'; players: readonly [SourcePlayer, SourcePlayer] }
  | { type: 'solo-two-vs-two-player'; player: SourcePlayer }
  | { type: 'three-vs-three-player'; player: SourcePlayer }

export type SourceLeaderboardRow = {
  identity: SourceLeaderboardIdentity
  rating: number
  best_rating: number
  rank: number
  wins: number
  losses: number
  region: RegionalLeaderboardScope
  tier: string | null
}

export type SourceLeaderboardPage = {
  rankings: SourceLeaderboardRow[]
  totalPages: number
}

export type LeaderboardPageSource = {
  fetchPage(input: {
    mode: LeaderboardMode
    region: RegionalLeaderboardScope
    page: number
  }): Promise<SourceLeaderboardPage>
}

type SourceErrorCode =
  | 'source_contract_invalid'
  | 'source_data_inconsistent'
  | 'source_rate_limited'
  | 'source_unavailable'
  | 'source_not_found'
  | 'source_transport_failed'

export type SourceErrorReason = 'page_past_end'

export class LeaderboardSourceError extends Error {
  // splits failures that share a code, because the code itself is logged and stored with failures
  public readonly reason: SourceErrorReason | undefined

  constructor(
    public readonly code: SourceErrorCode,
    message: string,
    public readonly retryable: boolean,
    options?: ErrorOptions & { reason?: SourceErrorReason },
  ) {
    super(message, options)
    this.name = 'LeaderboardSourceError'
    this.reason = options?.reason
  }
}

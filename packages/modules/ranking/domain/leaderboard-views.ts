import type { DayChange } from './day-change'
import type { LeaderboardScope, PublishedLeaderboardIdentity, PublishedLeaderboardRow } from './leaderboard-publication'
import type { LeaderboardMode, RegionalLeaderboardScope } from './leaderboard-source'

// ordered by rating, standing is the place by rating rather than the stored one
export type LeaderboardViewEntry = Omit<PublishedLeaderboardRow, 'peakRating'> & {
  peakRating: number | null
  games: number
  dayChange: DayChange | null
}

export type LeaderboardView =
  | {
      status: 'fresh' | 'stale'
      snapshotId: string
      generationId: string
      mode: LeaderboardMode
      region: LeaderboardScope
      observedAt: string
      publishedAt: string
      expectedNextPublicationAt: string
      provenance:
        | {
            source: 'brawlhalla-v1-ranked-leaderboard'
            contractVersion: 1 | 2
            pageDepth: number
          }
        | {
            source: 'v2-legacy'
            contractVersion: 1
            sourceChecksum: string
            importedAt: string
            completeness: 'frozen-repository-rows'
          }
      page: number
      pageSize: number
      hasMore: boolean
      totalRows: number
      // only 2% of the board played more games than this
      highGames: number
      entries: LeaderboardViewEntry[]
    }
  | {
      status: 'unavailable'
      reason: 'not_yet_published' | 'snapshot_not_found'
      mode: LeaderboardMode
      page: number
      pageSize: number
    }

export type RecentActivityEntry = {
  // the place on the whole board by rating, not the stored standing
  standing: number
  identity: PublishedLeaderboardIdentity
  region: RegionalLeaderboardScope
  rating: number
  ratingDelta: number
  winsDelta: number
  lossesDelta: number
  gamesDelta: number
}

export type RecentActivityView =
  | {
      status: 'fresh' | 'stale'
      mode: LeaderboardMode
      region: LeaderboardScope
      currentSnapshotId: string
      previousObservedAt: string
      currentObservedAt: string
      publishedAt: string
      expectedNextPublicationAt: string
      provenance: {
        source: 'brawlhalla-v1-ranked-leaderboard'
        contractVersion: 1 | 2
        pageDepth: number
      }
      page: number
      pageSize: number
      hasMore: boolean
      totalRows: number
      entries: RecentActivityEntry[]
    }
  | {
      status: 'unavailable'
      reason: 'not_enough_history' | 'scan_gap'
      mode: LeaderboardMode
      region: LeaderboardScope
      page: number
      pageSize: number
    }

type RecentActivityUnavailableReason = Extract<RecentActivityView, { status: 'unavailable' }>['reason']

export type RecentMoversView =
  | {
      status: 'available'
      mode: LeaderboardMode
      region: LeaderboardScope
      currentSnapshotId: string
      climbers: RecentActivityEntry[]
      drops: RecentActivityEntry[]
      mostGames: RecentActivityEntry[]
    }
  | {
      status: 'unavailable'
      reason: RecentActivityUnavailableReason
      mode: LeaderboardMode
      region: LeaderboardScope
    }

export type RecentMoversQueries = {
  getRecentMovers(input: { mode: LeaderboardMode; region: LeaderboardScope }): Promise<RecentMoversView>
}

export type PlayerValhallanEvidence = {
  oneVsOne: boolean
  fixedTwoVsTwoTeams: Array<{ brawlhallaIdOne: number; brawlhallaIdTwo: number }>
  soloTwoVsTwo: boolean
}

// by brawlhalla id, per mode
export type ValhallanList = {
  oneVsOne: number[]
  fixedTwoVsTwoTeams: PlayerValhallanEvidence['fixedTwoVsTwoTeams']
  soloTwoVsTwo: number[]
}

export type PlayerValhallanQueries = {
  playerValhallanEvidenceById(brawlhallaId: number): Promise<PlayerValhallanEvidence | null>
}

export type RankingQueries = {
  getLeaderboard(input: {
    mode: LeaderboardMode
    region: LeaderboardScope
    page: number
    pageSize?: number
    snapshotId?: string
    now?: Date
  }): Promise<LeaderboardView>
  getRecentActivity(input: {
    mode: LeaderboardMode
    region: LeaderboardScope
    page: number
    pageSize?: number
    snapshotId?: string
    now?: Date
  }): Promise<RecentActivityView>
}

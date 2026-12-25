import type { LeaderboardScope } from '../domain/leaderboard-publication'
import type { LeaderboardMode } from '../domain/leaderboard-source'

export const defaultBoardPageSize = 20

export type BoardPageInput = {
  mode: LeaderboardMode
  region: LeaderboardScope
  page: number
  pageSize?: number
  snapshotId?: string
  now?: Date
}

// test seam, runs inside the read transaction after the snapshot metadata is selected
export type BoardReadOptions = { afterMetadataRead?: () => Promise<void> }

import type { LeaderboardScope } from '../domain/leaderboard-publication'
import type { LeaderboardMode } from '../domain/leaderboard-source'
import { leaderboardModes, regionalLeaderboardScopes } from '../domain/leaderboard-source'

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

export function boundedPagination(page: number, pageSize = 20) {
  return {
    page: Math.max(1, Math.min(Number.isSafeInteger(page) ? page : 1, 500)),
    pageSize: Math.max(1, Math.min(Number.isSafeInteger(pageSize) ? pageSize : 20, 100)),
  }
}

export function validateScope(scope: string): asserts scope is LeaderboardScope {
  if (scope !== 'all' && !(regionalLeaderboardScopes as readonly string[]).includes(scope)) {
    throw new Error(`unsupported leaderboard scope ${scope}`)
  }
}

export function validateMode(mode: string): asserts mode is LeaderboardMode {
  if (!(leaderboardModes as readonly string[]).includes(mode)) {
    throw new Error(`unsupported leaderboard mode ${mode}`)
  }
}

import type { LeaderboardMode } from './leaderboard-source'

export const defaultLeaderboardPageDepth = 20
export const maxLeaderboardPageDepth = 20
export const defaultLeaderboardIntervalMs = 15 * 60 * 1000

export const leaderboardOperationKinds = [
  'leaderboard-1v1',
  'leaderboard-2v2',
  'leaderboard-solo-2v2',
  'leaderboard-3v3',
] as const
export type LeaderboardOperationKind = (typeof leaderboardOperationKinds)[number]

const leaderboardModeByOperationKind: Record<LeaderboardOperationKind, LeaderboardMode> = {
  'leaderboard-1v1': '1v1',
  'leaderboard-2v2': '2v2',
  'leaderboard-solo-2v2': 'solo2v2',
  'leaderboard-3v3': '3v3',
}

export function leaderboardModeFromOperationKind(kind: LeaderboardOperationKind): LeaderboardMode {
  return leaderboardModeByOperationKind[kind]
}

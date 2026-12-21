import type { LeaderboardMode } from '../domain/leaderboard-source'

export const metrics = {
  rating: 2100,
  best_rating: 2200,
  rank: 1,
  wins: 20,
  losses: 10,
  region: 'EU' as const,
  tier: 'Diamond',
}

export const player = (id: number, username: string) => ({ id, username })

export const realShapedRows: Record<LeaderboardMode, unknown> = {
  '1v1': { ...metrics, players: [player(42, 'Ada')] },
  '2v2': { ...metrics, players: [player(9, 'Nix'), player(3, 'Bodvar')] },
  solo2v2: { ...metrics, players: [player(43, 'Solo Ada')] },
  '3v3': { ...metrics, players: [player(44, 'Three Ada')] },
}

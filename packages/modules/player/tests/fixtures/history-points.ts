import type { HistoryPoint } from '../../domain/rating-history'

type PointChanges = Partial<Omit<HistoryPoint, 'at' | 'games' | 'source'>>

export function onLadder(at: string, games: number, changes: PointChanges = {}): HistoryPoint {
  return {
    at: new Date(at),
    region: 'EU',
    rating: 2000,
    peakRating: 2100,
    tier: 'Diamond',
    wins: 5,
    games,
    source: 'ladder',
    ...changes,
  }
}

export function refreshed(at: string, games: number, changes: PointChanges = {}): HistoryPoint {
  return { ...onLadder(at, games, { region: null, ...changes }), source: 'refresh' }
}

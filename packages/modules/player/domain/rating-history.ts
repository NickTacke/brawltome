import { refreshedTier } from './player-standing'
import { isRepeatedV0Answer } from './ranked-observation'

export type HistoryPoint = {
  at: Date
  // null on a point from a profile refresh, which doesn't record it
  region: string | null
  rating: number
  peakRating: number
  tier: string | null
  wins: number
  games: number
  source: 'ladder' | 'refresh'
}

// one ladder of one season, oldest first. before is the last point ahead of the first one here
export type LadderPoints = { before: HistoryPoint | null; points: HistoryPoint[] }

function firstOfEachGameCount(points: readonly HistoryPoint[]): HistoryPoint[] {
  return points.filter((point, index) => point.games !== points[index - 1]?.games)
}

// games only grow within a season, so fewer games that later come back are an older answer the ladder repeated. fewer
// that don't come back can be a new season we haven't noticed yet
export function withoutRepeats(ladder: readonly HistoryPoint[]): HistoryPoint[] {
  const kept: HistoryPoint[] = []

  for (const [index, point] of ladder.entries()) {
    const seenGames = kept.at(-1)?.games ?? 0
    const isRepeat = point.games < seenGames && ladder.slice(index + 1).some(({ games }) => games >= seenGames)

    if (!isRepeat) {
      kept.push(point)
    }
  }

  return kept
}

// the 1v1 points of one season, both lists oldest first. while the ladder lists a player it has every change, so
// refreshes only add what came before its first point and after its last
export function withRefreshes(ladder: readonly HistoryPoint[], refreshes: readonly HistoryPoint[]): HistoryPoint[] {
  const first = ladder.at(0)
  const last = ladder.at(-1)

  if (!first || !last) {
    return firstOfEachGameCount(refreshes)
  }

  // one with more games is a repeated answer, or still from the season before
  const earlier = refreshes.filter(({ at, games }) => at < first.at && games < first.games)

  const later = refreshes
    .filter((refresh) => refresh.at > last.at && !isRepeatedV0Answer(refresh, last))
    .map((refresh) => ({ ...refresh, tier: refreshedTier(refresh.tier, last.tier) }))

  const [, ...laterChanges] = firstOfEachGameCount([last, ...later])

  return [...firstOfEachGameCount(earlier), ...ladder, ...laterChanges]
}

export function pointsSince(points: readonly HistoryPoint[], since?: Date): LadderPoints {
  if (!since) {
    return { before: null, points: [...points] }
  }

  return {
    before: points.findLast(({ at }) => at < since) ?? null,
    points: points.filter(({ at }) => at >= since),
  }
}

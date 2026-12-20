import { timeAgo } from './utils'

// a V0 refresh, or the V1 leaderboard crawl
export type FreshnessSource = 'refresh' | 'leaderboard'

export interface SectionFreshness {
  at: string | Date
  source: FreshnessSource
}

type OneVsOneValues = { rating: number; peakRating: number; wins: number; games: number }

interface RankedProfileTimes {
  lastSuccessAt: string | null
  snapshot: { oneVsOne: OneVsOneValues } | null
}

interface LeaderboardObservation extends OneVsOneValues {
  observedAt: string
}

function validTime(value: string | Date | null | undefined): number | null {
  if (!value) {
    return null
  }

  const time = new Date(value).getTime()

  return Number.isNaN(time) ? null : time
}

// for sections drawn wholly from one V0 refresh: legends, teams, career stats
export function refreshFreshness(lastSuccessAt: string | Date | null | undefined): SectionFreshness | null {
  return lastSuccessAt && validTime(lastSuccessAt) !== null ? { at: lastSuccessAt, source: 'refresh' } : null
}

// the API swaps in a leaderboard observation newer than the refresh, but the ranked contract carries no time for it,
// so the swap is recognised by a newer standing that matches the shown numbers
export function oneVsOneFreshness(
  currentSeason: RankedProfileTimes | null | undefined,
  standing: LeaderboardObservation | null | undefined,
): SectionFreshness | null {
  const snapshot = currentSeason?.snapshot

  if (!snapshot) {
    return standing && validTime(standing.observedAt) !== null ? leaderboard(standing) : null
  }

  const refreshed = refreshFreshness(currentSeason.lastSuccessAt)
  const observedAt = validTime(standing?.observedAt)
  const refreshedAt = validTime(currentSeason.lastSuccessAt)

  if (!standing || observedAt === null || (refreshedAt !== null && observedAt <= refreshedAt)) {
    return refreshed
  }

  const shown = snapshot.oneVsOne

  const overlaid =
    shown.rating === standing.rating &&
    shown.peakRating === standing.peakRating &&
    shown.wins === standing.wins &&
    shown.games === standing.games

  return overlaid ? leaderboard(standing) : refreshed
}

function leaderboard(standing: LeaderboardObservation): SectionFreshness {
  return { at: standing.observedAt, source: 'leaderboard' }
}

// `compactPrefix` is for phones, where a refresh label shows only its age; screen readers still get `prefix`
export function freshnessLabel(freshness: SectionFreshness, now: Date = new Date()) {
  const age = timeAgo(freshness.at, now)

  return freshness.source === 'leaderboard'
    ? { prefix: 'From leaderboard', compactPrefix: 'Leaderboard', age }
    : { prefix: 'Updated', compactPrefix: null, age }
}

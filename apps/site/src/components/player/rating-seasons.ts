import type { PlayerRankedProfileContract, SeasonStartContract } from '@brawltome/contracts'
import { bandAt, isValhallan, tierOrBand } from './player-format'

type RatingHistory = NonNullable<PlayerRankedProfileContract['snapshot']>['ratingHistory']

export type HistoryPoint = Omit<RatingHistory[number], 'source'>
export type ChartPoint = HistoryPoint & { time: number }
export type Season = { id: number; points: ChartPoint[] }

// after a season starts the ladder keeps last season's standings for up to an hour, then it is down until two hours after
const lastStandingsMs = 60 * 60 * 1000
const ladderResetMs = 2 * lastStandingsMs

// a player who plays on right after the start still adds to last season's games until the ladder resets. games only grow
// within a season, so the new one begins where they drop
function firstPointOf(points: ChartPoint[], startMs: number): number {
  const first = points.findIndex(({ time }) => time >= startMs)

  if (first === -1) {
    return points.length
  }

  const resetEndMs = startMs + ladderResetMs

  const drop = points.findIndex((point, index) => {
    const previous = points[index - 1]

    return index >= first && previous?.time < resetEndMs && point.games < previous.games
  })

  if (drop !== -1) {
    return drop
  }

  // with nothing from before the start to compare with, only the first hour can still be last season's
  const newSeasonMs = first === 0 ? startMs + lastStandingsMs : resetEndMs
  const firstOfNew = points.findIndex(({ time }) => time >= newSeasonMs)

  return firstOfNew === -1 ? points.length : firstOfNew
}

// newest first
export function seasonsWithPoints(history: HistoryPoint[], seasonStarts: SeasonStartContract[]): Season[] {
  const points = history
    .map((point) => ({
      ...point,
      tier: tierOrBand(point.tier, point.rating),
      time: Date.parse(point.recordedAt),
    }))
    .sort((left, right) => left.time - right.time)

  const firstPoints = seasonStarts.map(({ startsAt }) => firstPointOf(points, Date.parse(startsAt)))

  const seasons = seasonStarts.map(({ season }, index) => ({
    id: season,
    points: points.slice(firstPoints[index], firstPoints[index + 1]),
  }))

  return seasons.filter((season) => season.points.length > 0).reverse()
}

function highestPoint(points: ChartPoint[]): ChartPoint {
  return points.reduce((best, point) => (point.rating >= best.rating ? point : best), points[0])
}

// seasons without points are left out, so there always is a last one
export function lastPoint(points: ChartPoint[]): ChartPoint {
  const last = points.at(-1)

  if (!last) {
    throw new Error('read the last rating point: the season has no points')
  }

  return last
}

// a peak from between two readings can be in a higher rank than either of them. Valhallan goes by place, so it can come at
// a lower rating than the peak
function highestTier(points: ChartPoint[], peak: number): string | null {
  const valhallan = points.find(({ tier }) => isValhallan(tier))

  if (valhallan) {
    return valhallan.tier
  }

  const highest = highestPoint(points)
  const reached = bandAt(peak)

  return bandAt(highest.rating) === reached ? highest.tier : reached.name
}

export function seasonTotals({ points }: Pick<Season, 'points'>) {
  const last = lastPoint(points)
  const peak = Math.max(...points.map((point) => Math.max(point.rating, point.peakRating)))

  return {
    tier: highestTier(points, peak),
    peak,
    wins: last.wins,
    games: last.games,
  }
}

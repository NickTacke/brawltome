import type { PlayerRankedProfileContract, SeasonStartContract } from '@brawltome/contracts'
import { tierOrBand } from './player-format'

type RatingHistory = NonNullable<PlayerRankedProfileContract['snapshot']>['ratingHistory']

export type HistoryPoint = Omit<RatingHistory[number], 'source'>
export type ChartPoint = HistoryPoint & { time: number }
export type Season = { id: number; points: ChartPoint[] }

const minimumSeasonPoints = 2
const tileCount = 4

// after a season starts the ladder keeps last season's standings for up to an hour, then it is down until this long after
const ladderResetMs = 2 * 60 * 60 * 1000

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

  // with nothing from before the start and no drop, all of it is the new season
  if (first === 0) {
    return first
  }

  const afterReset = points.findIndex(({ time }) => time >= resetEndMs)

  return afterReset === -1 ? points.length : afterReset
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

  return seasons.filter((season) => season.points.length >= minimumSeasonPoints).reverse()
}

// the first lines stay as tiles and the rest live in one menu, so the row never grows or scrolls; one picked from the
// menu takes the last tile, so its numbers are still on show
export function shownLines<Line extends { id: string }>(lines: Line[], selectedId: string): Line[] {
  const first = lines.slice(0, tileCount)
  const selected = lines.find((line) => line.id === selectedId)

  if (!selected || first.includes(selected)) {
    return first
  }

  return [...first.slice(0, tileCount - 1), selected]
}

export function highestPoint(points: ChartPoint[]): ChartPoint {
  return points.reduce((best, point) => (point.rating >= best.rating ? point : best), points[0])
}

// a season only gets a line from two points up, so it always has a last one
export function lastPoint(points: ChartPoint[]): ChartPoint {
  const last = points.at(-1)

  if (!last) {
    throw new Error('read the last rating point: the season has no points')
  }

  return last
}

export function seasonTotals({ points }: Pick<Season, 'points'>) {
  const last = lastPoint(points)

  return {
    tier: highestPoint(points).tier,
    peak: Math.max(...points.map((point) => Math.max(point.rating, point.peakRating))),
    wins: last.wins,
    games: last.games,
  }
}

import type { PlayerRankedProfileContract, SeasonStartContract } from '@brawltome/contracts'

export type HistoryPoint = NonNullable<PlayerRankedProfileContract['snapshot']>['ratingHistory'][number]
export type ChartPoint = HistoryPoint & { time: number }
export type Season = { id: number; points: ChartPoint[] }

const minimumSeasonPoints = 2
const seasonTileCount = 4

// after a season starts the ladder keeps last season's standings for up to an hour, then it is down until this long after
const ladderResetMs = 2 * 60 * 60 * 1000

// games only grow within a season, so a point from before the reset has at least as many as the one before it. without
// one before it, the next point having fewer gives it away
function isFromSeasonBefore(points: ChartPoint[], index: number): boolean {
  const { games } = points[index]
  const previous = points[index - 1]
  const next = points[index + 1]

  return previous ? games >= previous.games : next !== undefined && next.games < games
}

// a player who plays on right after the start still adds to last season's games until the ladder resets
function firstPointOf(points: ChartPoint[], startMs: number): number {
  const index = points.findIndex(
    ({ time }, at) => time >= startMs && (time >= startMs + ladderResetMs || !isFromSeasonBefore(points, at)),
  )

  return index === -1 ? points.length : index
}

// newest first
export function seasonsWithPoints(history: HistoryPoint[], seasonStarts: SeasonStartContract[]): Season[] {
  const points = history
    .map((point) => ({ ...point, time: Date.parse(point.recordedAt) }))
    .sort((left, right) => left.time - right.time)

  const firstPoints = seasonStarts.map(({ startsAt }) => firstPointOf(points, Date.parse(startsAt)))

  const seasons = seasonStarts.map(({ season }, index) => ({
    id: season,
    points: points.slice(firstPoints[index], firstPoints[index + 1]),
  }))

  return seasons.filter((season) => season.points.length >= minimumSeasonPoints).reverse()
}

// the newest seasons stay as tiles and the rest live in one menu, so the row never grows or scrolls;
// an older pick takes the last tile, so its numbers are still on show
export function shownSeasons(seasons: Season[], selectedId: string): Season[] {
  const newest = seasons.slice(0, seasonTileCount)
  const selected = seasons.find((season) => String(season.id) === selectedId)

  if (!selected || newest.includes(selected)) {
    return newest
  }

  return [...newest.slice(0, seasonTileCount - 1), selected]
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

export function seasonTotals({ points }: Season) {
  const last = lastPoint(points)

  return {
    tier: highestPoint(points).tier,
    peak: Math.max(...points.map((point) => Math.max(point.rating, point.peakRating))),
    wins: last.wins,
    games: last.games,
  }
}

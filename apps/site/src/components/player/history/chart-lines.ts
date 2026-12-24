import type { PlayerHistoryContract, SeasonStartContract } from '@brawltome/contracts'
import { fixEncoding } from '../../../lib'
import type { ChartPoint, HistoryPoint } from '../rating-seasons'
import { lastPoint, seasonsWithPoints, seasonTotals } from '../rating-seasons'

export type Ladder = PlayerHistoryContract['ladders'][number]
export type LadderPartner = NonNullable<Ladder['partner']>
export type ChartMode = Ladder['mode']

// what the graph can draw: a season of 1v1, of the best 2v2 team or of solo queue
export type ChartLine = {
  id: string
  title: string
  // of the best team, null outside 2v2
  partner: LadderPartner | null
  points: ChartPoint[]
  totals: ReturnType<typeof seasonTotals>
}

export type LinesByMode = Record<ChartMode, ChartLine[]>

export const modeNames: Record<ChartMode, string> = { '1v1': '1v1', '2v2': '2v2', solo2v2: 'Solo queue' }

export function partnerName({ brawlhallaId, name }: LadderPartner): string {
  return fixEncoding(name) || `Player ${brawlhallaId}`
}

function lineOfSeason(season: number, points: ChartPoint[], partner: LadderPartner | null): ChartLine {
  return { id: String(season), title: `Season ${season}`, partner, points, totals: seasonTotals({ points }) }
}

function chartPoints({ points }: Ladder): ChartPoint[] {
  return points.map((point) => ({ ...point, recordedAt: point.at, time: Date.parse(point.at) }))
}

// of a player's teams only the best one gets a line, the same one the page names beside its 2v2 numbers
function linesOfMode(seasons: PlayerHistoryContract[], mode: ChartMode): ChartLine[] {
  return seasons.flatMap(({ season, ladders }) => {
    const [best] = ladders
      .filter((ladder) => ladder.mode === mode && ladder.points.length > 0)
      .map((ladder) => ({ partner: ladder.partner, points: chartPoints(ladder) }))
      .sort((left, right) => lastPoint(right.points).rating - lastPoint(left.points).rating)

    return best ? [lineOfSeason(season, best.points, best.partner)] : []
  })
}

// newest season first. the profile has every season of 1v1, the ladders the other modes
export function linesByMode(
  history: HistoryPoint[],
  seasonStarts: SeasonStartContract[],
  ladderSeasons: PlayerHistoryContract[],
): LinesByMode {
  const newestFirst = ladderSeasons.toSorted((left, right) => right.season - left.season)

  return {
    '1v1': seasonsWithPoints(history, seasonStarts).map(({ id, points }) => lineOfSeason(id, points, null)),
    '2v2': linesOfMode(newestFirst, '2v2'),
    solo2v2: linesOfMode(newestFirst, 'solo2v2'),
  }
}

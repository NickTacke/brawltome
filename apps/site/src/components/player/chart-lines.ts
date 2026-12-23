import type { PlayerHistoryContract, SeasonStartContract } from '@brawltome/contracts'
import { fixEncoding } from '../../lib'
import type { ChartPoint, HistoryPoint } from './rating-seasons'
import { seasonsWithPoints, seasonTotals } from './rating-seasons'

export type Ladder = PlayerHistoryContract['ladders'][number]
export type ChartMode = Ladder['mode']

// one line the graph can draw: a season of 1v1, or a team or solo queue this season
export type ChartLine = {
  id: string
  title: string
  isCurrent: boolean
  points: ChartPoint[]
  totals: ReturnType<typeof seasonTotals>
}

export type LinesByMode = Record<ChartMode, ChartLine[]>

export const modeNames: Record<ChartMode, string> = { '1v1': '1v1', '2v2': '2v2', solo2v2: 'Solo queue' }

export function partnerName(partner: { brawlhallaId: number; name: string | null }): string {
  return fixEncoding(partner.name) || `Player ${partner.brawlhallaId}`
}

export function ladderLineId({ mode, partner }: Pick<Ladder, 'mode' | 'partner'>): string {
  return partner ? `${mode}-${partner.brawlhallaId}` : mode
}

function lineOfLadder(ladder: Ladder): ChartLine {
  const points = ladder.points.map((point) => ({
    ...point,
    recordedAt: point.at,
    time: Date.parse(point.at),
  }))

  return {
    id: ladderLineId(ladder),
    title: ladder.partner ? partnerName(ladder.partner) : modeNames[ladder.mode],
    isCurrent: true,
    points,
    totals: seasonTotals({ points }),
  }
}

function linesOfMode(ladders: Ladder[], mode: ChartMode): ChartLine[] {
  return ladders
    .filter((ladder) => ladder.mode === mode && ladder.points.length > 0)
    .map(lineOfLadder)
    .sort((left, right) => right.totals.games - left.totals.games)
}

export function linesByMode(
  history: HistoryPoint[],
  seasonStarts: SeasonStartContract[],
  ladders: Ladder[],
): LinesByMode {
  const currentSeason = seasonStarts.at(-1)?.season

  const seasons = seasonsWithPoints(history, seasonStarts).map((season) => ({
    id: String(season.id),
    title: `Season ${season.id}`,
    isCurrent: season.id === currentSeason,
    points: season.points,
    totals: seasonTotals(season),
  }))

  return { '1v1': seasons, '2v2': linesOfMode(ladders, '2v2'), solo2v2: linesOfMode(ladders, 'solo2v2') }
}

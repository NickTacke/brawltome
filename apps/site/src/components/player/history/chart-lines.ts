import type { PlayerHistoryContract, SeasonStartContract } from '@brawltome/contracts'
import { fixEncoding } from '../../../lib'
import type { ChartPoint, HistoryPoint } from '../rating-seasons'
import { seasonsWithPoints, seasonTotals } from '../rating-seasons'
import { playedStretch } from './chart-parts'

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

// most seasons before 43 were seen once, and a player can be seen again without a game in between. neither has a course
export function hasGraph({ points }: Pick<ChartLine, 'points'>): boolean {
  return playedStretch(points) !== null
}

// the season with the highest peak, null when there is nothing to compare it with
export function bestLine(lines: ChartLine[]): ChartLine | null {
  if (lines.length < 2) {
    return null
  }

  return lines.reduce((highest, line) => (line.totals.peak > highest.totals.peak ? line : highest))
}

export function partnerName({ brawlhallaId, name }: LadderPartner): string {
  return fixEncoding(name) || `Player ${brawlhallaId}`
}

// whose rating a mode shows. rows without a graph to open can each be of another team
export function shownTeam(line: ChartLine, lines: ChartLine[]): LadderPartner | null {
  const isOfAll = lines.every(({ partner }) => partner?.brawlhallaId === line.partner?.brawlhallaId)

  return hasGraph(line) || isOfAll ? line.partner : null
}

function lineOfSeason(season: number, points: ChartPoint[], partner: LadderPartner | null): ChartLine {
  return { id: String(season), title: `Season ${season}`, partner, points, totals: seasonTotals({ points }) }
}

function chartPoints({ points }: Ladder): ChartPoint[] {
  return points.map((point) => ({ ...point, recordedAt: point.at, time: Date.parse(point.at) }))
}

function lastRating({ points }: Ladder): number {
  return points.at(-1)?.rating ?? 0
}

// by the newest standing on the ladder. the page's 2v2 numbers are from its last update and can name another team
function bestOf(ladders: Ladder[], mode: ChartMode): Ladder | undefined {
  return ladders
    .filter((ladder) => ladder.mode === mode && ladder.points.length > 0)
    .toSorted((left, right) => lastRating(right) - lastRating(left))[0]
}

// what the page needs of a season: the points of the lines it draws, and of the other teams who was in them. the
// profile already has 1v1, back to the first season
export function drawnPart({ season, ladders }: PlayerHistoryContract): PlayerHistoryContract {
  const drawn = new Set([bestOf(ladders, '2v2'), bestOf(ladders, 'solo2v2')])

  return {
    season,
    ladders: ladders
      .filter(({ mode }) => mode !== '1v1')
      .map((ladder) => (drawn.has(ladder) ? ladder : { ...ladder, before: null, points: [], sessions: null })),
  }
}

function linesOfMode(seasons: PlayerHistoryContract[], mode: ChartMode): ChartLine[] {
  return seasons.flatMap(({ season, ladders }) => {
    const best = bestOf(ladders, mode)

    return best ? [lineOfSeason(season, chartPoints(best), best.partner)] : []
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

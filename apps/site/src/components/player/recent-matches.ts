import type { MatchSummaryContract } from '@brawltome/contracts'
import type { Line } from '../matches/list/line-of'
import { lineOf } from '../matches/list/line-of'
import { patchLabel, playedAtOf } from '../matches/list/played-at'
import type { ChartMode, Ladder } from './chart-lines'
import { ladderLineId } from './chart-lines'

// ranked games the ladder scans saw a player play, without knowing against whom
export type LadderRun = {
  mode: ChartMode
  partner: Ladder['partner']
  // the line of the graph they are on
  lineId: string
  from: number
  to: number
  games: number
  wins: number
  ratingChange: number
}

export type RecentEntry = { at: number } & (
  | { kind: 'run'; run: LadderRun }
  | { kind: 'match'; line: Line; undatedLabel: string | null }
)

const maximumEntries = 5

type SeenGames = Pick<LadderRun, 'from' | 'to' | 'games' | 'wins' | 'ratingChange'>

function sessionsOf({ sessions }: Ladder): SeenGames[] {
  return (sessions ?? []).map(({ startedAt, endedAt, ...games }) => ({
    ...games,
    from: Date.parse(startedAt),
    to: Date.parse(endedAt),
  }))
}

// the 2v2 ladders are read every few hours, too far apart to tell one evening from the next
function changesOf({ points }: Ladder): SeenGames[] {
  return points.flatMap((point, index) => {
    const previous = points[index - 1]

    if (!previous || point.games <= previous.games) {
      return []
    }

    const at = Date.parse(point.at)

    return {
      from: at,
      to: at,
      games: point.games - previous.games,
      wins: point.wins - previous.wins,
      ratingChange: point.rating - previous.rating,
    }
  })
}

function runsOf(ladder: Ladder): LadderRun[] {
  const { mode, partner, sessions } = ladder
  const seen = sessions ? sessionsOf(ladder) : changesOf(ladder)

  return seen.map((games) => ({
    ...games,
    mode,
    partner,
    lineId: ladderLineId(ladder),
  }))
}

// a match nobody knows the time of stands where its replay was read, as in the match lists, and says its patch
function entryOfMatch(match: MatchSummaryContract, playerId: number): RecentEntry {
  const playedAt = playedAtOf(match)

  return {
    kind: 'match',
    at: Date.parse(playedAt ?? match.parsedAt),
    line: lineOf(match, playerId),
    undatedLabel: playedAt === null ? patchLabel(match) : null,
  }
}

export function recentEntries(ladders: Ladder[], matches: MatchSummaryContract[], playerId: number): RecentEntry[] {
  const runs = ladders.flatMap(runsOf).map((run) => ({ kind: 'run' as const, at: run.to, run }))
  const played = matches.map((match) => entryOfMatch(match, playerId))

  return [...runs, ...played].sort((left, right) => right.at - left.at).slice(0, maximumEntries)
}

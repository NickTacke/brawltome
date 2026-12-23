import type { MatchSummaryContract } from '@brawltome/contracts'
import type { Line } from '../matches/list/line-of'
import { lineOf } from '../matches/list/line-of'
import { playedAtOf } from '../matches/list/played-at'
import type { ChartMode, Ladder } from './chart-lines'
import { ladderLineId, partnerName } from './chart-lines'

// ranked games the ladder scans saw a player play, without knowing against whom
export type LadderRun = {
  mode: ChartMode
  partner: Ladder['partner']
  // the line of the graph they are on
  lineId: string
  // the reading before its first games. they were played after it
  after: number
  from: number
  to: number
  games: number
  wins: number
  ratingChange: number
  // what it ended on
  rating: number
}

// null when no upload says when it was played
export type RecentMatch = { line: Line; partnerName: string | null; playedAt: number | null }

export type RecentRow =
  | { kind: 'run'; at: number; run: LadderRun; matches: RecentMatch[] }
  | { kind: 'match'; at: number; match: RecentMatch }

export type RecentRows = {
  // the newest first
  timed: RecentRow[]
  // nobody knows where these belong among the others
  untimed: RecentMatch[]
}

const maximumLines = 6
const maximumMatchesInRun = 2
// ranked games every day would push every replay out, and the other way round
const linesKeptForEach = 2

type SeenGames = Omit<LadderRun, 'mode' | 'partner' | 'lineId'>

function sessionsOf({ sessions, points, before }: Ladder): SeenGames[] {
  const readings = [...(before ? [before] : []), ...points].map(({ at, rating }) => ({ time: Date.parse(at), rating }))

  return (sessions ?? []).map(({ startedAt, endedAt, games, wins, ratingChange }) => {
    const from = Date.parse(startedAt)
    const to = Date.parse(endedAt)
    const last = readings.findLast(({ time }) => time <= to)

    return {
      after: readings.findLast(({ time }) => time < from)?.time ?? from,
      from,
      to,
      games,
      wins,
      ratingChange,
      rating: last?.rating ?? 0,
    }
  })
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
      after: Date.parse(previous.at),
      from: at,
      to: at,
      games: point.games - previous.games,
      wins: point.wins - previous.wins,
      ratingChange: point.rating - previous.rating,
      rating: point.rating,
    }
  })
}

function runsOf(ladder: Ladder): LadderRun[] {
  const { mode, partner, sessions } = ladder
  const seen = sessions ? sessionsOf(ladder) : changesOf(ladder)

  return seen.map((games) => ({ ...games, mode, partner, lineId: ladderLineId(ladder) }))
}

function partnerIn({ lead, followed }: Line) {
  return lead.length === 2 ? lead.find((player) => player !== followed) : undefined
}

// a ranked match is one of the games of a run. a pair that queued together has its own ladder, and one that was put
// together is on the solo queue's
function runWith({ line, playedAt }: RecentMatch, runs: LadderRun[]): LadderRun | undefined {
  if (playedAt === null || !line.match.isRanked || line.view.kind !== 'versus') {
    return undefined
  }

  const during = runs.filter(({ after, to }) => playedAt > after && playedAt <= to)

  if (line.lead.length === 1) {
    return during.find(({ mode }) => mode === '1v1')
  }

  const partnerId = partnerIn(line)?.brawlhallaId
  const withPartner = during.find(({ partner }) => partner !== null && partner.brawlhallaId === partnerId)

  return withPartner ?? during.find(({ mode }) => mode === 'solo2v2')
}

// a replay has the name of its day and the ladder the newest, so a partner on both goes by the ladder's
function partnerNameIn(line: Line, ladders: Ladder[]): string | null {
  const player = partnerIn(line)
  const partner = ladders.find((ladder) => ladder.partner?.brawlhallaId === player?.brawlhallaId)?.partner

  return partner?.name ? partnerName(partner) : (player?.name ?? null)
}

function matchOf(match: MatchSummaryContract, playerId: number, ladders: Ladder[]): RecentMatch {
  const playedAt = playedAtOf(match)
  const line = lineOf(match, playerId)

  return {
    line,
    partnerName: partnerNameIn(line, ladders),
    playedAt: playedAt === null ? null : Date.parse(playedAt),
  }
}

function playedFirst(left: RecentMatch, right: RecentMatch): number {
  return (right.playedAt ?? 0) - (left.playedAt ?? 0)
}

// takes rows from the top until the lines are used up, and holds back some for the kind that comes later
function fitted({ timed, untimed }: RecentRows): RecentRows {
  const runCount = timed.filter(({ kind }) => kind === 'run').length
  const matchesIn = (row: RecentRow) => (row.kind === 'run' ? row.matches.length : 1)
  const matchCount = untimed.length + timed.reduce((sum, row) => sum + matchesIn(row), 0)
  let linesLeft = maximumLines
  let runsLeft = maximumLines - Math.min(linesKeptForEach, matchCount)
  let matchesLeft = maximumLines - Math.min(linesKeptForEach, runCount)

  function takeMatches(matches: RecentMatch[]): RecentMatch[] {
    const taken = matches.slice(0, Math.min(matchesLeft, linesLeft))

    matchesLeft -= taken.length
    linesLeft -= taken.length

    return taken
  }

  const shown = timed.flatMap((row): RecentRow[] => {
    if (row.kind === 'match') {
      return takeMatches([row.match]).length > 0 ? [row] : []
    }

    if (runsLeft === 0 || linesLeft === 0) {
      return []
    }

    runsLeft -= 1
    linesLeft -= 1

    return [{ ...row, matches: takeMatches(row.matches) }]
  })

  return { timed: shown, untimed: takeMatches(untimed) }
}

export function recentRows(ladders: Ladder[], played: MatchSummaryContract[], playerId: number): RecentRows {
  const runs = ladders.flatMap(runsOf)
  const matches = played.map((match) => matchOf(match, playerId, ladders)).sort(playedFirst)
  const runOfMatch = new Map(matches.map((match) => [match, runWith(match, runs)]))

  const runRows = runs.map((run) => ({
    kind: 'run' as const,
    at: run.to,
    run,
    matches: matches.filter((match) => runOfMatch.get(match) === run).slice(0, maximumMatchesInRun),
  }))

  const matchRows = matches.flatMap((match) =>
    match.playedAt === null || runOfMatch.get(match) ? [] : { kind: 'match' as const, at: match.playedAt, match },
  )

  return fitted({
    timed: [...runRows, ...matchRows].sort((left, right) => right.at - left.at),
    untimed: matches.filter(({ playedAt }) => playedAt === null),
  })
}

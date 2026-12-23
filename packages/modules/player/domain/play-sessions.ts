import type { HistoryPoint, LadderPoints } from './rating-history'

export type PlaySession = {
  // the first and the last change we saw, not the first and the last game
  startedAt: Date
  endedAt: Date
  games: number
  wins: number
  ratingChange: number
}

type Change = { from: HistoryPoint; to: HistoryPoint }

const longestBreakMs = 3 * 60 * 60 * 1000

// since then the ladder history keeps every change. of the time before it only has the last standing of each player
const historyBeganAt = new Date('2026-12-23T20:08:00.000Z')

function changesOf({ before, points }: LadderPoints): Change[] {
  const seen = before ? [before, ...points] : points

  return seen.slice(1).map((to, index) => ({ from: seen[index], to }))
}

// a player on the ladder can't play without us seeing it. a new tier or region alone is no play
function isWatchedPlay({ from, to }: Change): boolean {
  return from.source === 'ladder' && to.at > historyBeganAt && to.games !== from.games
}

function isSameSession(session: PlaySession, { to }: Change): boolean {
  return to.at.getTime() - session.endedAt.getTime() <= longestBreakMs
}

function startedBy({ to }: Change): PlaySession {
  return { startedAt: to.at, endedAt: to.at, games: 0, wins: 0, ratingChange: 0 }
}

function withChange(session: PlaySession, { from, to }: Change): PlaySession {
  return {
    startedAt: session.startedAt,
    endedAt: to.at,
    games: session.games + to.games - from.games,
    wins: session.wins + to.wins - from.wins,
    ratingChange: session.ratingChange + to.rating - from.rating,
  }
}

// when they played on one ladder of one season. for 1v1 only: the 2v2 ladders are read too rarely to tell two evenings
// apart
export function playSessions(ladder: LadderPoints): PlaySession[] {
  const sessions: PlaySession[] = []

  for (const change of changesOf(ladder).filter(isWatchedPlay)) {
    const last = sessions.at(-1)

    if (last && isSameSession(last, change)) {
      sessions.splice(-1, 1, withChange(last, change))
    } else {
      sessions.push(withChange(startedBy(change), change))
    }
  }

  // the ladder can repeat an older answer, which takes games back for a moment
  return sessions.filter(({ games }) => games > 0)
}

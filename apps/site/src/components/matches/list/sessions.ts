import type { ListMatch } from '../matches-model'
import { isLoss, isWin, outcomeFor } from './outcome'
import { playedAtOf } from './played-at'

// the matches of one evening or afternoon, the newest first
export type Session = { matches: ListMatch[] }

// longer than this between two matches and the player had stopped
const sessionBreakMs = 45 * 60_000

function isAfterBreak(earlier: ListMatch, later: ListMatch): boolean {
  return Date.parse(playedAtOf(later)) - Date.parse(playedAtOf(earlier)) > sessionBreakMs
}

// matches come newest first
export function sessionsOf(matches: ListMatch[]): Session[] {
  const sessions: ListMatch[][] = []

  for (const match of matches) {
    const open = sessions.at(-1)
    const last = open?.at(-1)

    if (open && last && !isAfterBreak(match, last)) {
      open.push(match)
    } else {
      sessions.push([match])
    }
  }

  return sessions.map((session) => ({ matches: session }))
}

export type SessionRecord = { wins: number; losses: number }

// a match without a winner is in neither count
export function recordOf(matches: ListMatch[], playerId: number): SessionRecord {
  const results = matches.map((match) => outcomeFor(match, playerId))

  return { wins: results.filter(isWin).length, losses: results.filter(isLoss).length }
}

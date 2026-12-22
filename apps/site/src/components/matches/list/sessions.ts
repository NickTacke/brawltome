import type { ListMatch } from '../matches-model'
import { isLoss, isWin, outcomeFor } from './outcome'
import { playedAtOf } from './played-at'

// the matches of one evening or afternoon, the newest first, or those of one patch nobody knows the time of
export type Session = { matches: ListMatch[] }

// longer than this between two matches and the player had stopped
const sessionBreakMs = 45 * 60_000

function isSameSession(earlier: ListMatch, later: ListMatch): boolean {
  const earlierAt = playedAtOf(earlier)
  const laterAt = playedAtOf(later)

  if ((earlierAt === null || laterAt === null) && earlier.patch !== later.patch) {
    return false
  }

  if (earlierAt === null && laterAt === null) {
    return true
  }

  // on the current patch a match nobody knows the time of stands where it was read, often in the middle of an evening
  const gapMs = Date.parse(laterAt ?? later.parsedAt) - Date.parse(earlierAt ?? earlier.parsedAt)

  return Math.abs(gapMs) <= sessionBreakMs
}

// matches come newest first
export function sessionsOf(matches: ListMatch[]): Session[] {
  const sessions: ListMatch[][] = []

  for (const match of matches) {
    const open = sessions.at(-1)
    const last = open?.at(-1)

    if (open && last && isSameSession(match, last)) {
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

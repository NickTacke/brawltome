import type { ListMatch } from '../matches-model'
import { isUnranked } from './match-row-model'
import { isLoss, isWin, outcomeFor } from './outcome'
import { playedAtOf } from './played-at'

// the matches of one evening or afternoon, the newest first, or those of one patch nobody knows the time of
export type Session = { matches: ListMatch[] }

// longer than this between two matches and the player had stopped
const sessionBreakMs = 45 * 60_000

// a match nobody knows the time of stands where it was read, often in the middle of an evening: one player's come in
// together, and on the current patch soon after
export function isInReach(earlier: ListMatch, later: ListMatch): boolean {
  const earlierAt = playedAtOf(earlier)
  const laterAt = playedAtOf(later)

  if ((earlierAt === null || laterAt === null) && earlier.patch !== later.patch) {
    return false
  }

  const gapMs = Date.parse(laterAt ?? later.parsedAt) - Date.parse(earlierAt ?? earlier.parsedAt)

  return Math.abs(gapMs) <= sessionBreakMs
}

function cutAtBreaks(matches: ListMatch[]): ListMatch[][] {
  const runs: ListMatch[][] = []

  for (const match of matches) {
    const open = runs.at(-1)
    const last = open?.at(-1)

    if (open && last && isInReach(match, last)) {
      open.push(match)
    } else {
      runs.push([match])
    }
  }

  return runs
}

function isUntimed(run: ListMatch[]): boolean {
  return run.every((match) => playedAtOf(match) === null)
}

// when such matches were read says nothing of when they were played. a run with a time in it stays apart, or they
// would tie its evening to another
function joinUntimed(runs: ListMatch[][]): ListMatch[][] {
  const joined: ListMatch[][] = []

  for (const run of runs) {
    const last = joined.at(-1)

    if (last && isUntimed(last) && isUntimed(run) && last[0]?.patch === run[0]?.patch) {
      last.push(...run)
    } else {
      joined.push(run)
    }
  }

  return joined
}

// matches come newest first
export function sessionsOf(matches: ListMatch[]): Session[] {
  return joinUntimed(cutAtBreaks(matches)).map((session) => ({ matches: session }))
}

// unranked: how many matches of the run aren't counted
export type SessionRecord = { wins: number; losses: number; unranked?: number }

// a match without a winner is in neither count, and neither is an unranked one. null when fewer than two count, as
// one match has its result on its own line
export function recordOf(matches: ListMatch[], playerId: number): SessionRecord | null {
  const counted = matches.filter((match) => !isUnranked(match))

  if (counted.length < 2) {
    return null
  }

  const results = counted.map((match) => outcomeFor(match, playerId))

  return {
    wins: results.filter(isWin).length,
    losses: results.filter(isLoss).length,
    unranked: matches.length - counted.length,
  }
}

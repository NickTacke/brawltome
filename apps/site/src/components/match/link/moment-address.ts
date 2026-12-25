import type { MatchDetailContract } from '@brawltome/contracts'
import { isBeingRead } from '../match-page-model'

// a moment of a match in its address: `?t=83.46`, in seconds. to a hundredth, as a hit is over in a few of them

// undefined for anything that isn't a time, so the address is read as one without it
export function parseMoment(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : undefined
}

// the address of a match's last step can be rounded to just past its end
const roundedByMs = 10

// null for the start of the match, and for a time after its end
export function momentMsOf(seconds: number | undefined, durationMs: number): number | null {
  const timeMs = (seconds ?? 0) * 1000

  return timeMs > 0 && timeMs < durationMs + roundedByMs ? Math.min(timeMs, durationMs) : null
}

// the moment a link opens its match at. a match without a replay to play has none
export function linkedMomentOf(
  match: Pick<MatchDetailContract, 'timelinePath' | 'art' | 'durationMs'>,
  seconds: number | undefined,
): number | null {
  const hasReplay = match.timelinePath !== null || isBeingRead(match)

  return hasReplay ? momentMsOf(seconds, match.durationMs) : null
}

export function momentAddress(origin: string, matchId: string, timeMs: number): string {
  const seconds = Math.round(timeMs / 10) / 100

  return `${origin}/match/${matchId}${seconds > 0 ? `?t=${seconds}` : ''}`
}

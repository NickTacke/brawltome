import type { Moment } from '@brawltome/contracts'

// a few frames after the first hit, so the hit itself is on screen
export const holdMs = 60
// the last stretch before the hit plays slowed, so the eye is there when it lands
export const easeMs = 450
// scrubbing further than this from the stop ends the explanation
const nearMs = 500

export type ReviewState = {
  stops: Moment[]
  index: number
  // from heading for a stop until stopped on it
  isArriving: boolean
  timeMs: number
  isPlaying: boolean
  isOn: boolean
}

export type ReviewPhase = {
  stop: Moment | null
  hasArrived: boolean
  isEasing: boolean
  hasPlayedOn: boolean
  isStopped: boolean
  // the one before when on or heading for a stop, else the last one passed
  backIndex: number
}

export function reviewPhaseOf({ stops, index, isArriving, timeMs, isPlaying, isOn }: ReviewState): ReviewPhase {
  const stop = stops[index] ?? null
  const next = stops[index + 1] ?? null
  const untilStopMs = stop ? stop.timeMs + holdMs - timeMs : null
  const isHeading = isOn && isArriving && untilStopMs !== null
  // before the first stop there is none to play on from, and the first is the next
  const isPastStop = untilStopMs === null || untilStopMs < -nearMs
  const isNear = untilStopMs !== null && Math.abs(untilStopMs) < nearMs
  // a close next stop is headed for before its easing begins, or it would be played past
  const isNextClose = next !== null && next.timeMs + holdMs - timeMs < easeMs

  return {
    stop,
    hasArrived: isHeading && untilStopMs <= 0,
    isEasing: isHeading && untilStopMs > 0 && untilStopMs < easeMs,
    hasPlayedOn: isOn && !isArriving && isPlaying && next !== null && (isPastStop || isNextClose),
    isStopped: isOn && !isArriving && !isPlaying && isNear,
    backIndex: isNear || isArriving ? index - 1 : index,
  }
}

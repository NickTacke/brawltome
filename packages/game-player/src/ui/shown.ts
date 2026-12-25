import type { Verdict } from '../combo/attempt'
import type { Combo } from '../combo/combo'
import type { PlayerState } from '../player/player'
import type { Score } from './status-text'

// what the page says about its player
export type Shown = {
  combo: Combo | null
  state: PlayerState
  loadedPercent: number
  // from the start of the game to its first verdict, which goes in the same place
  isYourTurn: boolean
  verdict: Verdict | null
  score: Score
}

export const nothingYet: Shown = {
  combo: null,
  state: 'watching',
  loadedPercent: 0,
  isYourTurn: false,
  verdict: null,
  score: { tries: 0, landed: 0 },
}

export function afterState(before: Shown, state: PlayerState): Shown {
  return { ...before, state, isYourTurn: state === 'playing' }
}

// null once a verdict was there long enough
export function afterVerdict(before: Shown, verdict: Verdict | null): Shown {
  if (!verdict) {
    return { ...before, verdict }
  }

  const { tries, landed } = before.score
  const score = { tries: tries + 1, landed: landed + (verdict.kind === 'landed' ? 1 : 0) }

  return { ...before, isYourTurn: false, verdict, score }
}

import type { Verdict } from '../combo/attempt'
import type { Combo } from '../combo/combo'
import type { Exercise } from '../exercise/exercise'
import type { PlayerState } from '../player/player'
import type { Score } from './status-text'

// what the page says about its player
export type Shown = {
  recorded: Combo | Exercise | null
  state: PlayerState
  loadedPercent: number
  // of the last try, which stays there during the next one
  verdict: Verdict | null
  isVerdictOld: boolean
  score: Score
}

export const nothingYet: Shown = {
  recorded: null,
  state: 'watching',
  loadedPercent: 0,
  verdict: null,
  isVerdictOld: false,
  score: { tries: 0, landed: 0 },
}

// null once nobody plays any more
export function afterVerdict(before: Shown, verdict: Verdict | null): Shown {
  if (!verdict) {
    return { ...before, verdict, isVerdictOld: false }
  }

  const { tries, landed } = before.score
  const score = { tries: tries + 1, landed: landed + (verdict.kind === 'landed' ? 1 : 0) }

  return { ...before, verdict, isVerdictOld: false, score }
}

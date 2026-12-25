import type { PlayerState } from '../player/player'

export type Score = { tries: number; landed: number }

const scoreText = ({ tries, landed }: Score) => `${landed} of ${tries} landed`

// only what the picture doesn't show. free play has no line for it, so there it is kept for a game that failed
export function statusText(state: PlayerState, score: Score, hasCombo: boolean): string {
  if (state === 'failed') {
    return "The game didn't load, click to try again"
  }

  if (score.tries > 0) {
    return scoreText(score)
  }

  return state === 'playing' && hasCombo ? 'Esc to stop' : ''
}

// `true at 0–120%`, from the damages a combo was found true at
export function trueText(trueAt: number[]): string {
  const [first] = trueAt
  const last = trueAt.at(-1)

  if (first === undefined || last === undefined) {
    return ''
  }

  return first === last ? `true at ${first}%` : `true at ${first}–${last}%`
}

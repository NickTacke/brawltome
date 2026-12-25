import type { PlayerState } from '../player/player'

export type Score = { tries: number; landed: number }

export const scoreText = ({ tries, landed }: Score) => `${landed} of ${tries} landed`

// the line under the keys before a try is over. free play has none, so there it is kept for a game that failed
export function statusText(state: PlayerState, hasTries: boolean): string {
  if (state === 'failed') {
    return "The game didn't load, click to try again"
  }

  return state === 'playing' && hasTries ? 'R starts over, Esc stops' : ''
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

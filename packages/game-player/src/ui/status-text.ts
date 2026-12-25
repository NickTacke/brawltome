import type { PlayerState } from '../player/player'

export type Score = { tries: number; landed: number }

const scoreText = ({ tries, landed }: Score) => `${landed} of ${tries} landed`

export function statusText(state: PlayerState, score: Score): string {
  const hasTried = score.tries > 0

  switch (state) {
    case 'watching':
      return hasTried ? scoreText(score) : 'Click to play'
    case 'loading':
      return 'Loading the game, Esc to cancel'
    case 'playing':
      return `${hasTried ? scoreText(score) : 'Your turn'}, Esc to stop`
    case 'failed':
      return "The game didn't load, click to try again"
  }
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

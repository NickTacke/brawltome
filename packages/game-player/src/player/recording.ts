// a recording as moments to draw, looping
import type { Match } from '@brawltome/match-drawing'
import type { Combo, Recorded } from '../combo/combo'
import { STEP_MS } from '../game/pace'
import type { Moment } from '../picture/between-steps'
import { joinSteps } from '../picture/between-steps'
import type { LookReader } from '../picture/match-of-look'

// how long the last picture stays before it starts over
const mostLingerSteps = 45
// how long an input stays lit
const litSteps = 9

// what free play shows is a combo without moves, and standing about goes on without a pause
const isStandingAbout = (recorded: Recorded | Combo) => 'moves' in recorded && recorded.moves.length === 0

export function createRecording(recorded: Recorded | Combo, reader: LookReader) {
  const matches: Match[] = []

  // without the weapons on the ground, as one would drop and be gone again every time it starts over
  for (const look of recorded.looks) {
    matches.push(reader.matchOf(look, { before: matches.at(-1) }))
  }

  const movements = new Map<number, Match>()

  // the movement up to a step
  const movementTo = (index: number): Match => {
    const known = movements.get(index) ?? joinSteps(matches[index - 1], matches[index], reader.matchFrom)
    const movement = known ?? matches[index]

    movements.set(index, movement)

    return movement
  }

  const lastIndex = matches.length - 1
  const lingerSteps = isStandingAbout(recorded) ? 0 : mostLingerSteps

  return {
    matches,
    isOver: (elapsedMs: number) => elapsedMs / STEP_MS >= matches.length + lingerSteps,
    at: (elapsedMs: number): Moment => {
      const played = Math.max(0, elapsedMs / STEP_MS)
      const index = Math.min(Math.floor(played), lastIndex)
      const { endStep } = matches[index].source

      if (index === 0 || played > lastIndex) {
        return { match: matches[index], step: endStep }
      }

      return { match: movementTo(index), step: endStep - 1 + (played - index) }
    },
    // which input is being pressed, or -1
    pressAt: (elapsedMs: number): number => {
      const index = Math.floor(elapsedMs / STEP_MS)

      return recorded.presses.findIndex(({ at }) => index >= at && index < at + litSteps)
    },
  }
}

export type Recording = ReturnType<typeof createRecording>

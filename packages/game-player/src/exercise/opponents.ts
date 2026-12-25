// what the other player holds at each step of an exercise. each does one thing, and is named by it
import type { Button, Moment } from '@brawltome/game-core'

export type ExerciseOpponent = 'stands' | 'dSig out of reach' | 'dodges away'

export type AskedOpponent = { moment: Moment; step: number }
type Opponent = (asked: AskedOpponent) => Button[]

const nobody: Button[] = []
const tapSteps = 3
// how long they stand there before the signature. another time each try, or it would be about counting
const leastWaitSteps = 30
const mostWaitSteps = 90

function dSigOutOfReach(random: () => number): Opponent {
  const at = leastWaitSteps + Math.round(random() * (mostWaitSteps - leastWaitSteps))

  return ({ step }) => (step >= at && step < at + tapSteps ? ['down', 'heavy'] : nobody)
}

// out of the first hit on the first step they can, away from who hit them, and then nothing
function dodgesAway(): Opponent {
  let way: Button | undefined
  let hasDodged = false

  return ({ moment, step }) => {
    const { 1: me, 2: them } = moment.players

    if (moment.events.some(({ type, player }) => type === 'dodge' && player === 2)) {
      hasDodged = true
    }

    if (them.isStunned) {
      way ??= them.x < me.x ? 'left' : 'right'
    }

    if (hasDodged || way === undefined) {
      return nobody
    }

    // let go and pressed again until it comes out
    return them.isStunned || step % 2 === 1 ? [way] : [way, 'dodge']
  }
}

const opponents: Record<ExerciseOpponent, (random: () => number) => Opponent> = {
  stands: () => () => nobody,
  'dSig out of reach': dSigOutOfReach,
  'dodges away': dodgesAway,
}

export const createExerciseOpponent = (name: ExerciseOpponent, random: () => number = Math.random): Opponent =>
  opponents[name](random)

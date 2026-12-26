// what the other player holds at each step of an exercise. each does one thing, and is named by it
import type { Button, Moment } from '@brawltome/game-core'

export type ExerciseOpponent = 'stands' | 'dSig out of reach' | 'dodges away' | 'dodges any way'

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

// where a dodge out goes, seen from who hit them. none is on the spot
type Way = { side?: 'away' | 'toward'; isUp?: boolean }

const anyWay: Way[] = [
  {},
  { side: 'away' },
  { side: 'toward' },
  { isUp: true },
  { side: 'away', isUp: true },
  { side: 'toward', isUp: true },
]

function buttonsOf({ side, isUp }: Way, isLeftOfMe: boolean): Button[] {
  const away: Button = isLeftOfMe ? 'left' : 'right'
  const toward: Button = isLeftOfMe ? 'right' : 'left'
  const sideways = side === 'away' ? [away] : [toward]

  return [...(side ? sideways : []), ...(isUp ? (['up'] as const) : [])]
}

// out of the first hit on the first step they can, and then nothing
function dodgesOut(way: Way): Opponent {
  let held: Button[] | undefined
  let hasDodged = false

  return ({ moment, step }) => {
    const { 1: me, 2: them } = moment.players

    if (moment.events.some(({ type, player }) => type === 'dodge' && player === 2)) {
      hasDodged = true
    }

    if (them.isStunned) {
      held ??= buttonsOf(way, them.x < me.x)
    }

    if (hasDodged || held === undefined) {
      return nobody
    }

    // let go and pressed again until it comes out
    return them.isStunned || step % 2 === 1 ? held : [...held, 'dodge']
  }
}

const oneOf = (random: () => number): Way => anyWay[Math.floor(random() * anyWay.length)] ?? {}

const opponents: Record<ExerciseOpponent, (random: () => number) => Opponent> = {
  stands: () => () => nobody,
  'dSig out of reach': dSigOutOfReach,
  'dodges away': () => dodgesOut({ side: 'away' }),
  'dodges any way': (random) => dodgesOut(oneOf(random)),
}

export const isExerciseOpponent = (name: unknown): name is ExerciseOpponent =>
  typeof name === 'string' && Object.hasOwn(opponents, name)

export const createExerciseOpponent = (name: ExerciseOpponent, random: () => number = Math.random): Opponent =>
  opponents[name](random)

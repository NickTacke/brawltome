// plays one timing of a combo in the game, against one opponent or all of them. steps count from the start of the play
import type { Game, GameEvent, Hit, Input, Press } from '../../src'
import { cameOut, createStringCounter, play } from '../../src'
import { inOrder } from '../../src/internal'
import type { Opponent } from './opponents'
import { REACTING, reactionsOf, STANDING } from './opponents'
import { pressesOf } from './pressing'

export type Tried = { weapon: string; damage: number; inputs: Input[]; moves: string[] }

export type Outcome = {
  // every input came out, every move hit in order, and the game counted each hit as true
  isTrue: boolean
  hits: Hit[]
  // how many of the inputs came out, in order
  inputsOut: number
  // the step it was settled on
  endedAt: number
}

// longer than any combo takes
const mostSteps = 300
// out of the stun for longer than this and no hit is true any more
const mostFreeSteps = 2

function countInputs(inputs: Input[], before: number, events: GameEvent[]): number {
  return events
    .toSorted(inOrder)
    .reduce((count, event) => (count < inputs.length && cameOut(event, inputs[count]) ? count + 1 : count), before)
}

export function tryOnce(game: Game, tried: Tried, at: number[], theirs: Press[] = []): Outcome {
  const { weapon, damage, inputs, moves } = tried
  const counter = createStringCounter()
  const start = { 1: { weapon }, 2: { damage } }
  const presses = [...pressesOf(inputs, at), ...theirs]
  let hits: Hit[] = []
  let inputsOut = 0
  let freeSteps = 0
  let step = 0

  const areGood = () => hits.every(({ move, isTrue }, index) => move === moves[index] && isTrue)
  const isSettled = () => freeSteps > mostFreeSteps || hits.length >= moves.length || !areGood()

  for (const moment of play(game, { start, presses, steps: mostSteps })) {
    const before = moment.step - step
    const string = counter.read(moment)

    hits = string?.hits.map((hit) => ({ ...hit, at: hit.at - before, lastAt: hit.lastAt - before })) ?? hits
    inputsOut = countInputs(inputs, inputsOut, moment.events)
    freeSteps = hits.length > 0 && !moment.players[2].isStunned ? freeSteps + 1 : 0

    if (isSettled()) {
      break
    }

    step++
  }

  const isWhole = hits.length === moves.length && inputsOut === inputs.length

  return { isTrue: isWhole && areGood(), hits, inputsOut, endedAt: step }
}

// the first opponent who gets out of it, or undefined when it holds against everyone
export function whoGetsOut(game: Game, tried: Tried, at: number[]): string | undefined {
  const standing = tryOnce(game, tried, at)

  if (!standing.isTrue) {
    return STANDING
  }

  const reactsAt = standing.hits[0].at + 1

  const isOut = (opponent: Opponent) =>
    reactionsOf(opponent, reactsAt).some((theirs) => !tryOnce(game, tried, at, theirs).isTrue)

  return REACTING.find(isOut)?.name
}

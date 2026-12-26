// tries at an exercise in the game: its start, the other player, and the judge, one step at a time
import type { Button, Game, Slot } from '@brawltome/game-core'
import type { Verdict } from '../combo/attempt'
import type { Hold } from '../game/messages'
import type { ExerciseSetup } from './exercise'
import type { Judge } from './judge'
import { createExerciseOpponent } from './opponents'
import { createJudge } from './rules'

type RunGame = Pick<Game, 'about' | 'reset' | 'hold' | 'step'>
export type ExerciseStart = { weapon: string; damage: number; exercise: ExerciseSetup }

// the match under it ends a while later
const lastSteps = 300

export function createExerciseRun(game: RunGame, wanted: ExerciseStart, random?: () => number) {
  const { weapon, damage, exercise } = wanted
  const { start, withinSteps } = exercise
  let opponent = createExerciseOpponent(exercise.opponent, random)
  let judge: Judge = createJudge(exercise.rule)
  let step = 0
  let isDecided = false
  let verdict: Verdict | undefined

  const heldAtStart = (slot: Slot, at: number): Button[] =>
    start.presses
      .filter((press) => (press.slot ?? 1) === slot && at >= press.at && at < (press.until ?? press.at))
      .flatMap(({ buttons }) => [...buttons])

  const reset = () => {
    let moment = game.reset({ 1: { weapon }, 2: { damage } })

    for (let at = 0; at < start.steps; at++) {
      game.hold(1, heldAtStart(1, at))
      game.hold(2, heldAtStart(2, at))
      moment = game.step()
    }

    opponent = createExerciseOpponent(exercise.opponent, random)
    judge = createJudge(exercise.rule)
    step = 0
    isDecided = false
    verdict = undefined

    return moment
  }

  let moment = reset()

  // a try that nothing decides, as one where nobody does anything, begins again without a word
  const isTimeToStartOver = () =>
    (!isDecided && step > withinSteps) || start.steps + step > game.about.steps - lastSteps

  return {
    moment: () => moment,
    // how the try went, on the step it is decided
    verdict: () => verdict,
    reset: () => {
      moment = reset()
    },
    step: (held: Hold) => {
      game.hold(1, held.buttons, held)
      game.hold(2, opponent({ moment, step }))
      moment = game.step()
      verdict = isDecided ? undefined : judge(moment, step)
      isDecided ||= verdict !== undefined
      step++

      if (isTimeToStartOver()) {
        moment = reset()
      }
    },
  }
}

export type ExerciseRun = ReturnType<typeof createExerciseRun>

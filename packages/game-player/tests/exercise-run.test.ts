import { expect, test } from 'bun:test'
import type { Button, Moment, Slot } from '@brawltome/game-core'
import type { ExerciseSetup } from '../src/exercise/exercise'
import { createExerciseRun } from '../src/exercise/exercise-run'
import { createExerciseOpponent } from '../src/exercise/opponents'
import { knockedOut, momentAt } from './support/look'

const exercise: ExerciseSetup = {
  start: { presses: [{ buttons: ['right'], at: 0, until: 2 }], steps: 4 },
  opponent: 'dSig out of reach',
  rule: 'back on the stage',
  withinSteps: 50,
}

// a game that stands in the air, but for what a test changes
function fakeGame(change: (moment: Moment, step: number) => Moment = (moment) => moment) {
  const held: Record<Slot, string[]> = { 1: [], 2: [] }
  let resets = 0
  let played = 0

  const now = () => change({ ...momentAt(played), players: { 1: inAir, 2: momentAt(0).players[2] } }, played)

  return {
    held,
    resets: () => resets,
    about: { format: 1, patch: '11.00', steps: 8700, players: [] },
    reset: () => {
      resets++
      played = 0
      held[1] = []
      held[2] = []

      return now()
    },
    hold: (slot: Slot, buttons: Iterable<Button>) => {
      held[slot].push([...buttons].join('+'))
    },
    step: () => {
      played++

      return now()
    },
  }
}

const inAir = { ...momentAt(0).players[1], isInAir: true, x: 3000 }
const nothing = { buttons: [], isNeutralFirst: true }

const start = (game: ReturnType<typeof fakeGame>) =>
  createExerciseRun(game, { weapon: 'Sword', damage: 0, exercise }, () => 0)

test('plays to its start before anybody plays', () => {
  const game = fakeGame()

  expect(start(game).moment().step).toBe(4)
  expect(game.held[1]).toEqual(['right', 'right', '', ''])
})

test('the other player does their one thing, at a time of its own', () => {
  const game = fakeGame()
  const run = start(game)

  for (let step = 0; step < 35; step++) {
    run.step(nothing)
  }

  const pressed = game.held[2].slice(exercise.start.steps).flatMap((held, step) => (held ? [step] : []))

  expect(pressed).toEqual([30, 31, 32])
})

test('says how it went once, on the step it is decided', () => {
  const run = start(fakeGame((moment, step) => (step < 8 ? moment : { ...moment, players: { ...fallen } })))
  const said: Array<string | undefined> = []

  for (let step = 0; step < 6; step++) {
    run.step(nothing)
    said.push(run.verdict()?.text)
  }

  expect(said).toEqual([undefined, undefined, undefined, 'Fell with a jump left', undefined, undefined])
})

const fallen = { 1: { ...inAir, ...knockedOut }, 2: momentAt(0).players[2] }

test('starts over without a word when nothing decides it', () => {
  const game = fakeGame()
  const run = start(game)

  for (let step = 0; step < exercise.withinSteps + 1; step++) {
    run.step(nothing)
  }

  expect(game.resets()).toBe(2)
  expect(run.verdict()).toBeUndefined()
  expect(run.moment().step).toBe(exercise.start.steps)
})

test('who dodges away does it on the first step they can, and once', () => {
  const opponent = createExerciseOpponent('dodges away')
  const stunned = momentAt(1, { isStunned: true, x: 50 })
  const free = momentAt(2, { x: 50 })
  const dodged = momentAt(3, { x: 50 }, [{ step: 3, type: 'dodge', player: 2 }])

  expect(opponent({ moment: free, step: 0 })).toEqual([])
  expect(opponent({ moment: stunned, step: 1 })).toEqual(['right'])
  expect(opponent({ moment: free, step: 2 })).toEqual(['right', 'dodge'])
  expect(opponent({ moment: dodged, step: 4 })).toEqual([])
  expect(opponent({ moment: free, step: 6 })).toEqual([])
})

test('who dodges any way takes another one each time', () => {
  const waysOf = (random: number) => {
    const opponent = createExerciseOpponent('dodges any way', () => random)

    return opponent({ moment: momentAt(1, { isStunned: true, x: 50 }), step: 1 })
  }

  expect([0, 0.2, 0.4, 0.5, 0.7, 0.99].map(waysOf)).toEqual([
    [],
    ['right'],
    ['left'],
    ['up'],
    ['right', 'up'],
    ['left', 'up'],
  ])
})

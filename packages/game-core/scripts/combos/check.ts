// plays everything a combo's file says in the game again, and gives what turns out wrong
import { isDeepStrictEqual } from 'node:util'
import type { Game } from '../../src'
import type { ComboFile } from './combo-file'
import { timingOf } from './combo-file'
import { leastGapOf, OPENER_AT, writtenPressesOf } from './pressing'
import { looksOf } from './record'
import { landingTimings } from './timings'
import { tryOnce, whoGetsOut } from './trying'
import type { Window } from './windows'
import { isInWindows, stepsIn, windowOf } from './windows'

type Problems = Generator<string, void>

const pressedAt = ({ presses }: ComboFile) => presses.map(({ at }) => at)

function* checkRecording(game: Game, combo: ComboFile): Problems {
  const at = pressedAt(combo)

  if (at[0] !== OPENER_AT || !isDeepStrictEqual(combo.presses, writtenPressesOf(combo.inputs, at))) {
    yield "its presses aren't those of its inputs"
  }

  if (!isDeepStrictEqual(combo.looks, looksOf(game, combo, at))) {
    yield 'its presses give another recording'
  }

  if (tryOnce(game, combo, at).hits.at(0)?.lastAt !== combo.openerHitAt) {
    yield `its opener doesn't hit last at step ${combo.openerHitAt}`
  }

  if (!isInWindows(combo.windows, timingOf(combo))) {
    yield 'its recording is pressed outside its own windows'
  }
}

function* checkDamages(game: Game, combo: ComboFile): Problems {
  const proven = combo.provenAt.map(({ damage }) => damage)

  if (!isDeepStrictEqual(proven, combo.trueAt) || !proven.includes(combo.damage)) {
    yield `it says true at ${combo.trueAt.join(', ')}, with a proof at ${proven.join(', ')}`
  }

  for (const { damage, at } of [{ damage: combo.damage, at: pressedAt(combo) }, ...combo.provenAt]) {
    const name = whoGetsOut(game, { ...combo, damage }, at)

    if (name) {
      yield `at ${damage}%, pressed at ${at.join(', ')}, it doesn't hold against one who ${name}`
    }
  }
}

// a press with others after it holds by their windows, and those are checked themselves
function* checkInside(game: Game, combo: ComboFile, window: Window, stepsOf: (step: number) => number[]): Problems {
  const { after, first, last } = window

  if (after.length + 1 < combo.windows.length) {
    for (const step of stepsIn(window)) {
      if (!combo.windows[after.length + 1].some((next) => isDeepStrictEqual(next.after, [...after, step]))) {
        yield `step ${step} has no window after it`
      }
    }

    return
  }

  for (const step of new Set([first, last])) {
    const name = whoGetsOut(game, combo, stepsOf(step))

    if (name) {
      yield `step ${step} doesn't hold against one who ${name}`
    }
  }
}

function* checkOutside(game: Game, combo: ComboFile, window: Window, stepsOf: (step: number) => number[]): Problems {
  const { after, first, last } = window
  const index = after.length + 1

  const isPossible = (step: number) => {
    const [before, at] = stepsOf(step).slice(-2)

    return at - before >= leastGapOf(combo.inputs, index) && !windowOf(combo.windows, after, step)
  }

  for (const step of [first - 1, last + 1].filter(isPossible)) {
    if (landingTimings(game, combo, stepsOf(step)).some((at) => whoGetsOut(game, combo, at) === undefined)) {
      yield `step ${step} holds as well`
    }
  }
}

function* checkWindow(game: Game, combo: ComboFile, window: Window): Problems {
  const { inputs, damage, openerHitAt } = combo
  const { after } = window
  const stepsOf = (step: number) => [OPENER_AT, ...[...after, step].map((one) => one + openerHitAt)]
  const where = [inputs[after.length + 1], ...(after.length > 0 ? ['after', after.join(', ')] : [])].join(' ')

  for (const checked of [checkInside, checkOutside]) {
    for (const problem of checked(game, combo, window, stepsOf)) {
      yield `at ${damage}%, ${where}: ${problem}`
    }
  }
}

export function* checkCombo(game: Game, combo: ComboFile): Problems {
  if (combo.windows.length !== combo.inputs.length - 1 || combo.presses.length !== combo.inputs.length) {
    yield 'it has no window or no press for some of its inputs'

    return
  }

  yield* checkRecording(game, combo)
  yield* checkDamages(game, combo)

  for (const window of combo.windows.flat()) {
    yield* checkWindow(game, combo, window)
  }
}

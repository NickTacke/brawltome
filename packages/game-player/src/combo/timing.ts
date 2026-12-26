// which press of a try fell outside its window, and by how much
import type { Button, Input } from '@brawltome/game-core'
import { mainButtonOf } from '@brawltome/game-core'
import type { Pressed } from '../game/messages'

// the steps a press may fall on for the combo to stay true, counted from the opener's last hit
export type Window = {
  // when the presses between the opener and this one came
  after: number[]
  first: number
  last: number
}

// for each press after the opener, its windows after every timing of the presses before it, from the soonest on. mostly
// that is one
export type Windows = Window[][]

export type Opener = {
  // the step it came out on, and the step of its last hit
  at: number
  hitAt: number
}

export type Slip =
  | { kind: 'missing'; input: Input }
  // the steps it was away from its window
  | { kind: 'early' | 'late'; input: Input; steps: number }

type Press = { step: number; button: Button }

const isAfter = (press: Press, before: Press) =>
  press.step > before.step || (press.step === before.step && press.button !== before.button)

const isSameTiming = (one: number[], other: number[]) => one.every((step, index) => step === other[index])

const isIn = (at: number, { first, last }: Window) => at >= first && at <= last

// by the window it was closest to. of two as close it is the later one, as a press comes out at once there
function slipOf(input: Input, at: number, windows: Window[]): Slip | undefined {
  if (windows.some((window) => isIn(at, window))) {
    return undefined
  }

  const slips = windows.toReversed().map(({ first, last }): Extract<Slip, { steps: number }> => {
    return at < first ? { kind: 'early', input, steps: first - at } : { kind: 'late', input, steps: at - last }
  })

  return slips.toSorted((one, other) => one.steps - other.steps).at(0)
}

// the first in the order of the inputs, as one that goes wrong takes the ones after it along
export function firstSlip(inputs: Input[], windows: Windows, pressed: Pressed[], opener: Opener): Slip | undefined {
  const presses = pressed.flatMap(({ step, buttons }) => buttons.map((button): Press => ({ step, button })))
  const [first, ...rest] = inputs
  const timing: number[] = []
  let before: Press = { step: opener.at, button: mainButtonOf(first) }

  for (const [index, input] of rest.entries()) {
    const button = mainButtonOf(input)
    const own = windows[index].filter(({ after }) => isSameTiming(after, timing))
    const candidates = presses.filter((press) => press.button === button && isAfter(press, before))
    const slipAt = ({ step }: Press) => slipOf(input, step - opener.hitAt, own)
    // pressed too early and then again in time still counts
    const press = candidates.find((one) => !slipAt(one)) ?? candidates.at(0)

    if (!press) {
      return { kind: 'missing', input }
    }

    const slip = slipAt(press)

    if (slip) {
      return slip
    }

    timing.push(press.step - opener.hitAt)
    before = press
  }

  return undefined
}

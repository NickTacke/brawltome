import { expect, test } from 'bun:test'
import type { Button, Input } from '@brawltome/game-core'
import type { Slip, Windows } from '../src/combo/timing'
import { firstSlip } from '../src/combo/timing'
import type { Pressed } from '../src/game/messages'

const inputs: Input[] = ['dlight', 'jump', 'sair']

// the later the jump, the sooner the sair has to follow
const windows: Windows = [
  [{ after: [], first: 4, last: 6 }],
  [
    { after: [4], first: 4, last: 9 },
    { after: [5], first: 5, last: 8 },
    { after: [6], first: 7, last: 7 },
  ],
]

const opener = { at: 100, hitAt: 120 }

const press = (step: number, ...buttons: Button[]): Pressed => ({ step: 120 + step, buttons, held: buttons })

const slipOf = (...presses: Pressed[]): Slip | undefined => firstSlip(inputs, windows, presses, opener)

test('nothing is wrong with presses inside their windows', () => {
  expect(slipOf(press(4, 'jump'), press(9, 'light'))).toBeUndefined()
  expect(slipOf(press(4, 'jump', 'light'))).toBeUndefined()
})

test('a window depends on when the press before it came', () => {
  expect(slipOf(press(6, 'jump'), press(8, 'light'))).toEqual({ kind: 'late', input: 'sair', steps: 1 })
  expect(slipOf(press(5, 'jump', 'light'))).toBeUndefined()
  expect(slipOf(press(6, 'jump', 'light'))).toEqual({ kind: 'early', input: 'sair', steps: 1 })
})

test('names the first press that was off, not the ones after it', () => {
  expect(slipOf(press(1, 'jump'), press(20, 'light'))).toEqual({ kind: 'early', input: 'jump', steps: 3 })
  expect(slipOf(press(1, 'jump'))).toEqual({ kind: 'early', input: 'jump', steps: 3 })
  expect(slipOf(press(10, 'jump'), press(11, 'light'))).toEqual({ kind: 'late', input: 'jump', steps: 4 })
})

test('of two windows it is the closest one that counts', () => {
  const twice: Windows = [
    [
      { after: [], first: -3, last: 2 },
      { after: [], first: 8, last: 9 },
    ],
  ]

  const slipAt = (step: number) => firstSlip(['dlight', 'jump'], twice, [press(step, 'jump')], opener)

  expect([slipAt(2), slipAt(8)]).toEqual([undefined, undefined])
  expect(slipAt(3)).toEqual({ kind: 'late', input: 'jump', steps: 1 })
  expect(slipAt(5)).toEqual({ kind: 'early', input: 'jump', steps: 3 })
  expect(slipAt(11)).toEqual({ kind: 'late', input: 'jump', steps: 2 })
})

test('pressed too early and again in time counts as in time', () => {
  expect(slipOf(press(-8, 'jump'), press(1, 'jump'), press(5, 'jump'), press(6, 'light'))).toBeUndefined()
  expect(slipOf(press(4, 'jump'), press(8, 'light'), press(12, 'light'))).toBeUndefined()
  expect(slipOf(press(1, 'jump'), press(8, 'jump'))).toEqual({ kind: 'early', input: 'jump', steps: 3 })
})

test('an input that was never pressed after the one before it is missing', () => {
  expect(slipOf()).toEqual({ kind: 'missing', input: 'jump' })
  expect(slipOf(press(3, 'light'), press(4, 'jump'))).toEqual({ kind: 'missing', input: 'sair' })
})

test("the opener's own press isn't the next one of the same button", () => {
  const slip = firstSlip(['dlight', 'slight'], [[{ after: [], first: 10, last: 18 }]], [press(-20, 'light')], opener)

  expect(slip).toEqual({ kind: 'missing', input: 'slight' })
})

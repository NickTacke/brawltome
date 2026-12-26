import { expect, test } from 'bun:test'
import type { Button } from '@brawltome/game-core'
import { createStartGate } from '../src/player/start-gate'

const held = (buttons: Button[], tapped: Button[] = []) => ({ buttons, tapped, isNeutralFirst: true })

test('a start on the ground goes at once', () => {
  const gate = createStartGate(0)

  gate.arrive(1000)
  expect(gate.pass(1000, held([]))).toBe(true)
})

test('a start in mid-air stands still for a moment, or until a press', () => {
  const gate = createStartGate(500)

  gate.arrive(1000)
  expect(gate.pass(1400, held(['left']))).toBe(false)
  expect(gate.pass(1500, held(['left']))).toBe(true)

  gate.close(true)
  gate.arrive(3000)
  expect(gate.pass(3100, held([], ['jump']))).toBe(true)
  expect(gate.pass(3116, held([]))).toBe(true)
})

test('it waits for somebody who did nothing the last time', () => {
  const gate = createStartGate(500)

  gate.close(false)
  expect(gate.isThere()).toBe(false)

  gate.arrive(1000)
  expect(gate.isThere()).toBe(true)
  expect(gate.pass(9000, held([]))).toBe(false)
  expect(gate.pass(9016, held(['left']))).toBe(true)
})

import { expect, test } from 'bun:test'
import type { GameEvent } from '@brawltome/game-core'
import { createProgress } from '../src/combo/progress'
import { attack, hit } from './support/look'

const jump = (step: number): GameEvent => ({ step, type: 'jump', player: 1 })
const dodge = (step: number): GameEvent => ({ step, type: 'dodge', player: 1 })

test('counts the inputs they did, in order', () => {
  const progress = createProgress(['dlight', 'jump', 'sair'])

  expect(progress.read([jump(1)])).toBe(0)
  expect(progress.read([attack(2, 'HammerDown')])).toBe(1)
  // not again, nor for what it did, nor for what the other one does
  expect(progress.read([attack(30, 'HammerDown'), hit(31, 'HammerDown'), { ...jump(32), player: 2 }])).toBe(1)
  // of one step, the attack told of first
  expect(progress.read([attack(40, 'HammerAirSide'), jump(40)])).toBe(3)
  expect(progress.read([jump(60)])).toBe(3)

  progress.clear()
  expect(progress.read([])).toBe(0)
})

test('a first input again is a new try', () => {
  const progress = createProgress(['dlight', 'jump', 'sair'])

  // all of it whiffed, so no verdict starts it over
  expect(progress.read([attack(1, 'SwordDown'), jump(20), attack(22, 'SwordAirSide')])).toBe(3)
  expect(progress.read([attack(60, 'SwordDown')])).toBe(1)
  expect(progress.read([jump(80), attack(100, 'SwordDown')])).toBe(1)
})

test('a chase dodge is any dodge', () => {
  const progress = createProgress(['dlight', 'chase dodge', 'nair'])

  expect(progress.read([attack(1, 'SwordDown'), dodge(28), attack(30, 'SwordAir')])).toBe(3)
})

test('a dodge in the air is a gravity cancel where the combo has one', () => {
  const progress = createProgress(['dlight', 'jump', 'gravity cancel', 'nlight'])

  expect(progress.read([attack(1, 'SwordDown'), jump(28), dodge(34)])).toBe(3)
  expect(progress.read([attack(36, 'SwordNeutral')])).toBe(4)
})

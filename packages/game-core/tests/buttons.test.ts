import { expect, test } from 'bun:test'
import type { GameEvent } from '../src'
import { buttonsOf, cameOut, isInput, mainButtonOf } from '../src'
import { inOrder } from '../src/internal'
import { attack } from './support/look'

test('a gravity cancel is dodge alone, and a recovery goes toward them', () => {
  expect(isInput('gravity cancel')).toBe(true)
  expect(buttonsOf('gravity cancel')).toEqual(['dodge'])
  expect(buttonsOf('rec')).toEqual(['right', 'heavy'])
})

test('every input has one button that is no direction', () => {
  expect([mainButtonOf('sair'), mainButtonOf('jump'), mainButtonOf('chase dodge')]).toEqual(['light', 'jump', 'dodge'])
})

test('knows an input by what the game tells of it', () => {
  const dodge: GameEvent = { step: 1, type: 'dodge', player: 1 }

  expect(cameOut(attack(1, 'SwordAirSide'), 'sair')).toBe(true)
  expect(cameOut(attack(1, 'SwordAirSide'), 'nair')).toBe(false)

  expect([cameOut(dodge, 'chase dodge'), cameOut(dodge, 'gravity cancel'), cameOut(dodge, 'jump')]).toEqual([
    true,
    true,
    false,
  ])

  expect(cameOut({ ...dodge, player: 2 }, 'chase dodge')).toBe(false)
})

test('a jump comes before the attack out of it on the same step', () => {
  const jump: GameEvent = { step: 2, type: 'jump', player: 1 }

  expect([attack(2, 'SwordAirSide'), jump, attack(1, 'SwordDown')].sort(inOrder).map(({ type }) => type)).toEqual([
    'attack',
    'jump',
    'attack',
  ])
})

import { describe, expect, test } from 'bun:test'
import { choiceOf, firstOf, searchOf, weaponsOf } from '../src/components/learn/learn-choice'
import { barOf, trueRangeOf } from '../src/components/learn/true-range'

const swordOne = { id: 'sword-one', weapon: 'Sword', inputs: ['dlight', 'sair'], trueAt: [0] }
const swordTwo = { id: 'sword-two', weapon: 'Sword', inputs: ['dlight', 'dair'], trueAt: [0] }
const hammerOne = { id: 'hammer-one', weapon: 'Hammer', inputs: ['dlight', 'slight'], trueAt: [0] }
const combos = [swordOne, swordTwo, hammerOne]
const first = { weapon: 'Sword', combo: swordOne }

describe('what an address asks for', () => {
  test('is the first combo without one, or with one the files do not have', () => {
    expect(choiceOf(combos, {})).toEqual(first)
    expect(choiceOf(combos, { combo: 'nothing' })).toEqual(first)
    expect(choiceOf(combos, { room: 'axe' })).toEqual(first)
  })

  test('is its combo, on the tab of that weapon', () => {
    expect(choiceOf(combos, { combo: 'hammer-one' })).toEqual({ weapon: 'Hammer', combo: hammerOne })
  })

  test('is the training room of a weapon', () => {
    expect(choiceOf(combos, { room: 'hammer' })).toEqual({ weapon: 'Hammer', combo: null })
    expect(choiceOf(combos, { room: 'Hammer' })).toEqual({ weapon: 'Hammer', combo: null })
  })

  test('is a training room when the files list no combos', () => {
    expect(choiceOf([], {})).toEqual({ weapon: 'Sword', combo: null })
  })

  test('leads back to the same choice', () => {
    const room = { weapon: 'Hammer', combo: null }

    expect(searchOf(first)).toEqual({ combo: 'sword-one' })
    expect(choiceOf(combos, searchOf(room))).toEqual(room)
  })
})

test('weapons and their first combo are in the order of the files', () => {
  expect(weaponsOf(combos)).toEqual(['Sword', 'Hammer'])
  expect(firstOf(combos, 'Hammer')).toEqual({ weapon: 'Hammer', combo: hammerOne })
})

test('the bar goes from the lowest to the highest damage it is true at', () => {
  const barFor = (trueAt: number[]) => {
    const range = trueRangeOf(trueAt)

    return range && barOf(range)
  }

  expect(barFor([0, 30, 60])).toEqual({ left: '0%', width: '40%' })
  expect(barFor([75, 150])).toEqual({ left: '50%', width: '50%' })
  expect(barFor([])).toBeNull()
})

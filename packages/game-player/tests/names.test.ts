import { expect, test } from 'bun:test'
import { inputName, startingName } from '../src/combo/names'

test('moves are called what players write, and the rest are words', () => {
  expect(['dlight', 'sair', 'rec', 'gp', 'ssig', 'gravity cancel', 'jump', 'chase dodge'].map(inputName)).toEqual([
    'dLight',
    'sAir',
    'Rec',
    'GP',
    'sSig',
    'GC',
    'jump',
    'chase dodge',
  ])
})

test('only words get a capital at the start of a sentence', () => {
  expect(['jump', 'chase dodge', 'rec', 'sair', 'gravity cancel'].map(startingName)).toEqual([
    'Jump',
    'Chase dodge',
    'Rec',
    'sAir',
    'GC',
  ])
})

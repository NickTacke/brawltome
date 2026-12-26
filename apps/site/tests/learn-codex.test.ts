import { describe, expect, test } from 'bun:test'
import type { CodexEntry } from '../src/components/learn/codex/codex'
import { choiceOf, searchOf, shownEntries, startsOf } from '../src/components/learn/codex/codex-choice'
import { countedLine, landedLine, playersLine, proofLine, weaponLine } from '../src/components/learn/codex/codex-lines'
import { barOf, trueRangeOf } from '../src/components/learn/codex/true-range'
import { codex } from './learn-fixtures'

function entryOf(id: string): CodexEntry {
  const entry = codex.entries.find((one) => one.id === id)

  if (!entry) {
    throw new Error(`no entry ${id}`)
  }

  return entry
}

function weaponLineOf(name: string): string {
  const weapon = codex.weapons.find((one) => one.weapon === name)

  if (!weapon) {
    throw new Error(`no weapon ${name}`)
  }

  return weaponLine(weapon, codex)
}

describe('what an address filters by', () => {
  test('is everything of Sword without a weapon, or with one nobody knows', () => {
    const everything = { weapon: 'Sword', starts: null, damage: 'any' as const }

    expect(choiceOf(codex, {})).toEqual(everything)
    expect(choiceOf(codex, { weapon: 'spoon', starts: 'taunt', damage: 12 })).toEqual(everything)
  })

  test('leads back to the same choice', () => {
    const choice = { weapon: 'Hammer', starts: 'dlight', damage: '100' as const }

    expect(searchOf(choice)).toEqual({ weapon: 'hammer', starts: 'dlight', damage: 100 })
    expect(choiceOf(codex, searchOf(choice))).toEqual(choice)
  })

  test('leaves out a start the weapon does not have, and a damage only the game knows', () => {
    expect(choiceOf(codex, { weapon: 'gauntlets', starts: 'dlight', damage: 100 })).toEqual({
      weapon: 'Gauntlets',
      starts: null,
      damage: 'any',
    })
  })
})

describe('the strings of a weapon', () => {
  const idsOf = (search: Parameters<typeof choiceOf>[1]) =>
    shownEntries(codex, choiceOf(codex, search)).map(({ entry }) => entry.id)

  test('stand by how they start, then by how often players land them', () => {
    expect(idsOf({ weapon: 'sword' })).toEqual(['sword-often', 'sword-rare', 'sword-slight-nlight'])
    expect(idsOf({ weapon: 'sword', starts: 'slight' })).toEqual(['sword-slight-nlight'])
  })

  test('are dim where they are not true', () => {
    const shown = shownEntries(codex, choiceOf(codex, { weapon: 'hammer', damage: 100 }))

    expect(shown.map(({ entry, isDimmed }) => [entry.id, isDimmed])).toEqual([
      ['hammer-short', true],
      ['hammer-long', false],
    ])
  })

  test('only offer the starts that are there', () => {
    const there = startsOf(codex, 'Sword').filter(({ isThere }) => isThere)

    expect(there.map(({ start }) => start)).toEqual(['dlight', 'slight'])
  })
})

describe('what the page says', () => {
  test('of a string is true only when the game was asked', () => {
    expect(proofLine(entryOf('sword-often'))).toBe('True at 0–150%')
    expect(proofLine(entryOf('gauntlets-slight-rec'))).toBe('They can dodge it. 0 of 55')
    expect(proofLine({ ...entryOf('gauntlets-slight-rec'), noTime: 50 })).toBe('50 of 55 with no time to dodge')
  })

  test('of its players counts them, and says nothing of nobody', () => {
    expect(playersLine(entryOf('sword-often'))).toBe('10 players')
    expect(playersLine({ ...entryOf('sword-often'), players: 1 })).toBe('1 player')
    expect(playersLine(entryOf('sword-rare'))).toBe('')
  })

  test('of the matches is what was counted in them', () => {
    const often = entryOf('sword-often')

    expect(landedLine(often, 145)).toBe('Players land it: 13 of 14 with no time to dodge.')

    expect(landedLine({ ...often, isPairOnly: true }, 145)).toBe(
      'dLight > dAir in matches: 13 of 14 with no time to dodge.',
    )

    expect(landedLine(entryOf('hammer-long'), 145)).toBe('Nobody landed it in 145 matches.')

    expect(countedLine(entryOf('gauntlets-slight-rec'), 145)).toBe(
      'Landed 55 times in 145 matches. No time to dodge in 0. 29 players.',
    )
  })

  test('of a weapon is how much is known of it', () => {
    expect(weaponLineOf('Sword')).toBe('true in the game')
    expect(weaponLineOf('Gauntlets')).toBe('800 follow-ups in 90 matches. 20 with no time to dodge.')
    expect(weaponLineOf('Greatsword')).toBe('73 follow-ups in 19 matches. Too few to say anything yet.')
  })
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

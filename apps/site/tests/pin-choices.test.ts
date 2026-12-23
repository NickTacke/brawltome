import { describe, expect, test } from 'bun:test'
import { enterChoice, pinChoices } from '../src/components/account/pin-choices'

function hit(brawlhallaId: number) {
  return {
    brawlhallaId,
    name: `Player ${brawlhallaId}`,
    region: 'EU',
    rating: 1300,
    viewCount: 0,
    bestLegendNameKey: 'bodvar',
    matchedAlias: null,
  }
}

const nobody = { pinnedIds: new Set<number>(), ownId: null }

describe('pinChoices', () => {
  test('marks who is pinned already and who is the visitor', () => {
    const choices = pinChoices([hit(1), hit(2), hit(3)], 'pla', { pinnedIds: new Set([2]), ownId: 3 })

    expect(choices.map(({ state }) => state)).toEqual(['open', 'pinned', 'own'])
  })

  test('shows the first six', () => {
    const players = Array.from({ length: 9 }, (_, index) => hit(index + 1))

    expect(pinChoices(players, 'pla', nobody)).toHaveLength(6)
  })

  test('adds a typed id the search does not know', () => {
    expect(pinChoices([], 'id: 77', nobody)).toEqual([{ brawlhallaId: 77, hit: null, state: 'open' }])
  })

  test('lists a typed id once when the search knows it', () => {
    expect(pinChoices([hit(77)], '77', nobody)).toHaveLength(1)
  })
})

describe('enterChoice', () => {
  const choices = pinChoices([hit(1), hit(2)], 'pla', { pinnedIds: new Set([2]), ownId: null })

  test('pins the highlighted player', () => {
    expect(enterChoice(choices, 0, 'pla')?.brawlhallaId).toBe(1)
  })

  test('pins nobody while nothing is highlighted', () => {
    expect(enterChoice(choices, -1, 'pla')).toBeNull()
  })

  test('pins nobody who is pinned already', () => {
    expect(enterChoice(choices, 1, 'pla')).toBeNull()
  })

  test('pins a typed id without a highlight', () => {
    expect(enterChoice(pinChoices([], '77', nobody), -1, '77')?.brawlhallaId).toBe(77)
  })
})

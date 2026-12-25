import { describe, expect, test } from 'bun:test'
import { inRunOrder } from '../../domain/run-order'
import type { RawMatch } from '../../source/response-schemas'
import { match } from './builders'

function set(matchId: string, name: string, scores: [number, number]): RawMatch {
  return match({ matchId, scores, opponent: [{ brawlhallaId: null, name }] })
}

// brawltools sends the highest id first
function runOf(sets: RawMatch[], placement: number): string[] {
  return inRunOrder(sets.toReversed(), placement).map(
    ({ opponent, scores }) => `${opponent[0]?.name} ${scores.join('-')}`,
  )
}

describe('the order of a run', () => {
  test('a win out of the losers bracket ends on the final and its reset', () => {
    // the 1v1 of the world championship expo 2024, as start.gg numbers it
    const sets = [
      set('82416360', 'BBBalloonBoy', [3, 0]),
      set('82416361', 'whoiskyna', [2, 3]),
      set('82416362', 'whoiskyna', [3, 0]),
      set('82416363', 'whoiskyna', [3, 0]),
      set('82416377', 'Marckiem00', [3, 1]),
    ]

    expect(runOf(sets, 1)).toEqual([
      'BBBalloonBoy 3-0',
      'whoiskyna 2-3',
      'Marckiem00 3-1',
      'whoiskyna 3-0',
      'whoiskyna 3-0',
    ])
  })

  test('second place out of the losers bracket ends on the lost reset', () => {
    // the 1v1 of the autumn royale 2024
    const sets = [
      set('80935349', 'Marckiem00', [0, 3]),
      set('80935350', 'Marckiem00', [3, 1]),
      set('80935351', 'Marckiem00', [1, 3]),
      set('80935365', 'Mounir', [3, 2]),
    ]

    expect(runOf(sets, 2)).toEqual(['Marckiem00 0-3', 'Mounir 3-2', 'Marckiem00 3-1', 'Marckiem00 1-3'])
  })

  test('second place that lost the first set of the final ends on it', () => {
    const sets = [
      set('6472', 'Snowy', [1, 3]),
      set('6474', 'Snowy', [0, 3]),
      set('6534', 'megD', [3, 1]),
      set('6536', 'hardy', [3, 1]),
    ]

    expect(runOf(sets, 2)).toEqual(['Snowy 1-3', 'megD 3-1', 'hardy 3-1', 'Snowy 0-3'])
  })

  test('a run without a loss stays as it is, also when it beat someone twice in a row', () => {
    const sets = [set('1', 'Kyna', [3, 0]), set('2', 'Kyna', [3, 1]), set('3', 'Boomie', [3, 2])]

    expect(runOf(sets, 1)).toEqual(['Kyna 3-0', 'Kyna 3-1', 'Boomie 3-2'])
  })

  test('a third place stays as it is', () => {
    const sets = [set('1', 'Kyna', [0, 3]), set('2', 'Boomie', [3, 0]), set('3', 'Sandstorm', [2, 3])]

    expect(runOf(sets, 3)).toEqual(['Kyna 0-3', 'Boomie 3-0', 'Sandstorm 2-3'])
  })

  test('a team is the same opponent when its players swap places', () => {
    const team = (names: string[]) => names.map((name) => ({ brawlhallaId: null, name }))

    const sets = [
      match({ matchId: '1', scores: [1, 3], opponent: team(['Blaze', 'acno?']) }),
      match({ matchId: '2', scores: [3, 1], opponent: team(['Blaze', 'acno?']) }),
      match({ matchId: '3', scores: [3, 2], opponent: team(['acno?', 'Blaze']) }),
      match({ matchId: '4', scores: [3, 0], opponent: team(['Taya.', 'Ahmet_']) }),
    ]

    const order = inRunOrder(sets.toReversed(), 1).map(({ matchId }) => matchId)

    expect(order).toEqual(['1', '4', '2', '3'])
  })

  test('long ids count by their end, whatever way they came', () => {
    const sets = [
      set('fcc82355-f62d-4ec3-2633-08dd9ef0ba33', 'second', [3, 2]),
      set('a938932a-8a21-4c90-25b7-08dd9ef0ba33', 'first', [3, 0]),
      set('06717a0c-610f-4a74-2684-08dd9ef0ba33', 'third', [0, 3]),
    ]

    expect(runOf(sets, 9)).toEqual(['first 3-0', 'second 3-2', 'third 0-3'])
  })

  test('start times decide when every set has one', () => {
    const late = { ...set('1', 'late', [3, 0]), startTime: 300 }
    const early = { ...set('2', 'early', [0, 3]), startTime: 100 }

    expect(runOf([late, early], 2)).toEqual(['early 0-3', 'late 3-0'])
  })
})

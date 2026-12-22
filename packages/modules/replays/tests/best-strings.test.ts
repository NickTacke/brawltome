import { describe, expect, test } from 'bun:test'
import type { MatchInsights } from '@brawltome/contracts'
import { readMatchInsights } from '@brawltome/match-insights'
import { bestStringsOf } from '../best-strings'
import { insightLine } from './fixtures/insight-lines'

type Hit = [move: string, damage: number]

function punish(attacker: number, hits: Hit[]) {
  return {
    attacker,
    hits: hits.map(([move, damage]) => ({ move, weapon: 'Axe', damage })),
    damage: hits.reduce((total, [, damage]) => total + damage, 0),
  }
}

function insightsWith(punishes: Array<ReturnType<typeof punish>>): MatchInsights {
  return { insights: { punishes } } as unknown as MatchInsights
}

describe('the best string of each player', () => {
  test('is their hardest one, its damage rounded and its moves in order', () => {
    const strings = bestStringsOf(
      insightsWith([
        punish(1, [
          ['Side light', 10.2],
          ['Side air', 10.2],
        ]),
        punish(1, [
          ['Down light', 12.3],
          ['Neutral air', 15.4],
        ]),
        punish(2, [
          ['Side light', 4],
          ['Recovery', 5],
        ]),
      ]),
    )

    expect(strings.get(1)).toEqual({
      damage: 28,
      moves: [
        { move: 'Down light', weapon: 'Axe' },
        { move: 'Neutral air', weapon: 'Axe' },
      ],
    })

    expect(strings.get(2)?.damage).toBe(9)
  })

  test('is never a single hit, however hard', () => {
    const strings = bestStringsOf(
      insightsWith([
        punish(1, [['Side sig', 40]]),
        punish(1, [
          ['Side light', 5],
          ['Side air', 5],
        ]),
      ]),
    )

    expect(strings.get(1)?.damage).toBe(10)
    expect(bestStringsOf(insightsWith([punish(1, [['Side sig', 40]])])).size).toBe(0)
  })

  test('is the first of two that did as much', () => {
    const strings = bestStringsOf(
      insightsWith([
        punish(1, [
          ['Side light', 5],
          ['Side air', 5],
        ]),
        punish(1, [
          ['Down light', 5],
          ['Side air', 5],
        ]),
      ]),
    )

    expect(strings.get(1)?.moves[0]?.move).toBe('Side light')
  })

  test('is none in a match without insights', () => {
    expect(bestStringsOf(null).size).toBe(0)
  })

  test('reads from a real match', () => {
    const strings = bestStringsOf(readMatchInsights(JSON.parse(insightLine('duel-a')), null))

    expect(new Set(strings.keys())).toEqual(new Set([1, 2]))

    expect(strings.get(2)).toEqual({
      damage: 55,
      moves: ['Side light', 'Neutral air', 'Down light', 'Side light', 'Side light'].map((move) => ({
        move,
        weapon: 'Fists',
      })),
    })
  })
})

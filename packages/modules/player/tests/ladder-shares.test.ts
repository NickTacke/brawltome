import { describe, expect, test } from 'bun:test'
import { ladderShares } from '../domain/ladder-shares'

const standing = (rating: number, players: number) => ({ rating, players, games: players * 10, wins: players * 5 })

describe('ladderShares', () => {
  test('counts the share at each rating or higher, lowest rating first', () => {
    const { players, steps } = ladderShares([standing(1500, 6), standing(1510, 3), standing(1520, 1)], 10)

    expect(players).toBe(10)

    expect(steps.map(({ rating, topPercent }) => [rating, topPercent])).toEqual([
      [1500, 100],
      [1510, 40],
      [1520, 10],
    ])
  })

  test('keeps the ratings nobody has between the lowest and the highest', () => {
    const { steps } = ladderShares([standing(1500, 3), standing(1530, 1)], 10)

    expect(steps.map(({ rating, players, topPercent }) => [rating, players, topPercent])).toEqual([
      [1500, 3, 100],
      [1510, 0, 25],
      [1520, 0, 25],
      [1530, 1, 25],
    ])
  })

  test('adds up regions that share a rating', () => {
    const { players, steps } = ladderShares([standing(1500, 3), standing(1500, 1)], 10)

    expect(players).toBe(4)
    expect(steps).toEqual([{ rating: 1500, players: 4, games: 40, wins: 20, topPercent: 100 }])
  })

  test('the best of a big ladder is not at 0%', () => {
    const { steps } = ladderShares([standing(1500, 299_999), standing(1510, 1)], 10)

    expect(steps.at(-1)?.topPercent).toBe(0.0003333)
  })

  test('has no steps for a ladder nobody is on', () => {
    expect(ladderShares([], 10)).toEqual({ players: 0, steps: [] })
  })
})

import { describe, expect, test } from 'bun:test'
import { readMatchStory } from '../src/components/match/page/match-story'
import { waveKosOf, waveOf } from '../src/components/match/page/timeline/damage-wave'
import { readInsights } from './match-fixtures'

const count = 120

describe.each(['duel-a', 'doubles-a'] as const)('the timeline of %s', (name) => {
  const story = readMatchStory(readInsights(name))
  const wave = waveOf(story, count)
  const slotsOf = (index: number) => story.sides[index]?.players.map(({ slot }) => slot) ?? []

  test('has the damage of each side on its own half', () => {
    const slotsIn = (columns: typeof wave.up) => new Set(columns.flatMap(({ parts }) => parts.map(({ slot }) => slot)))
    const [winners, losers] = [new Set(slotsOf(0)), new Set(slotsOf(1))]

    expect([wave.up.length, wave.down.length]).toEqual([count, count])
    expect(slotsIn(wave.up)).toEqual(winners)
    expect(slotsIn(wave.down)).toEqual(losers)
  })

  test('stands between nothing and the top, with every part of a stretch counted', () => {
    for (const { height, parts } of [...wave.up, ...wave.down]) {
      expect(height).toBeLessThanOrEqual(1)
      expect(height > 0).toBe(parts.length > 0)

      if (parts.length > 0) {
        expect(parts.reduce((sum, { share }) => sum + share, 0)).toBeCloseTo(1)
      }
    }
  })

  test('has everybody knocked out on the side that took the stock', () => {
    const kos = waveKosOf(story)

    expect(kos).toHaveLength(story.kos.length)
    expect(kos.every(({ victim, isUp }) => slotsOf(isUp ? 1 : 0).includes(victim.slot))).toBe(true)
  })
})

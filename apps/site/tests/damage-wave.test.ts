import { describe, expect, test } from 'bun:test'
import { readMatchStory } from '../src/components/match/page/match-story'
import { waveBarsOf, waveKosOf } from '../src/components/match/page/timeline/damage-wave'
import { readInsights } from './match-fixtures'

describe.each(['duel-a', 'doubles-a'] as const)('the timeline of %s', (name) => {
  const story = readMatchStory(readInsights(name))
  const slotsOf = (index: number) => story.sides[index]?.players.map(({ slot }) => slot) ?? []

  test('has every opening on the side of who landed it', () => {
    const bars = waveBarsOf(story)

    expect(bars).toHaveLength(story.openings.length)
    expect(bars.every(({ attacker, isUp }) => slotsOf(isUp ? 0 : 1).includes(attacker))).toBe(true)
  })

  test('is tallest at the most damage and inside the match everywhere', () => {
    const bars = waveBarsOf(story)
    const most = Math.max(...story.openings.map(({ damage }) => damage))
    const tallest = bars.find(({ height }) => height === Math.max(...bars.map((bar) => bar.height)))

    expect(story.openings.find(({ index }) => index === tallest?.key)?.damage).toBe(most)
    expect(tallest?.height).toBeCloseTo(1)
    expect(bars.every(({ from, length }) => from >= 0 && length >= 0 && from + length <= 1.0001)).toBe(true)
  })

  test('has everybody knocked out on the side that took the stock', () => {
    const kos = waveKosOf(story)

    expect(kos).toHaveLength(story.kos.length)
    expect(kos.every(({ victim, isUp }) => slotsOf(isUp ? 1 : 0).includes(victim.slot))).toBe(true)
  })
})

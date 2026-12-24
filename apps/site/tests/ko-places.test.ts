import { describe, expect, test } from 'bun:test'
import type { MatchStory } from '../src/components/match/page/match-story'
import { readMatchStory } from '../src/components/match/page/match-story'
import { koPlacesOf } from '../src/components/match/page/timeline/ko-places'
import { readInsights } from './match-fixtures'

function storyWith(timesMs: number[]): MatchStory {
  const story = readMatchStory(readInsights('duel-a'))
  const [ko] = story.kos

  if (!ko) {
    throw new Error('duel-a has no KO')
  }

  return { ...story, durationMs: 100_000, kos: timesMs.map((timeMs) => ({ ...ko, timeMs })) }
}

describe('the KOs on the seek line', () => {
  test('stand at the moment they happened, every one of them', () => {
    const story = readMatchStory(readInsights('doubles-a'))
    const places = koPlacesOf(story)

    expect(places).toHaveLength(story.kos.length)

    for (const { ko, at } of places) {
      expect(at).toBeCloseTo(ko.timeMs / story.durationMs)
    }
  })

  test('move on when they would cover the one before', () => {
    const nudges = koPlacesOf(storyWith([20_000, 21_000, 22_000, 60_000])).map(({ nudge }) => nudge)

    expect(nudges).toEqual([0, 1, 2, 0])
  })
})

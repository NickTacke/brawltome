import { describe, expect, test } from 'bun:test'
import { readMatchStory } from '../src/components/match/page/match-story'
import { damageLanesOf, heightOf } from '../src/components/match/page/timeline/damage-lanes'
import { readInsights } from './match-fixtures'

describe.each(['duel-a', 'doubles-a'] as const)('the timeline of %s', (name) => {
  const story = readMatchStory(readInsights(name))
  const sides = damageLanesOf(story)
  const lanes = sides.flat()

  test('has a lane for each player, the sides in the order of the page', () => {
    expect(sides.map((side) => side.map(({ player }) => player.slot))).toEqual(
      story.sides.map(({ players }) => players.map(({ slot }) => slot)),
    )
  })

  test('ends a life in each KO, at the moment it happened', () => {
    const ends = lanes.flatMap(({ player, lives }) =>
      lives.flatMap(({ ko, to }) => (ko ? [{ slot: player.slot, victim: ko.victim, to, timeMs: ko.timeMs }] : [])),
    )

    expect(ends).toHaveLength(story.kos.length)

    for (const { slot, victim, to, timeMs } of ends) {
      expect(victim).toBe(slot)
      expect(to).toBeCloseTo(timeMs / story.durationMs)
    }
  })

  test('climbs without a gap, from nothing to what the player was knocked out at', () => {
    for (const { steps, ko } of lanes.flatMap(({ lives }) => lives)) {
      expect(steps[0]).toMatchObject({ from: 0, damage: 0 })
      expect(steps.at(-1)?.to).toBe(1)

      for (const [index, step] of steps.slice(1).entries()) {
        expect(step.from).toBe(steps[index]?.to ?? -1)
        expect(step.damage).toBeGreaterThanOrEqual(steps[index]?.damage ?? 0)
      }

      if (ko) {
        expect(steps.at(-1)?.damage).toBeCloseTo(ko.damage, 0)
      }
    }
  })
})

test('a fresh stock still shows, and nothing stands out of its lane', () => {
  expect(heightOf(0)).toBeGreaterThan(0)
  expect(heightOf(90)).toBeGreaterThan(heightOf(40))
  expect(heightOf(320)).toBe(1)
})

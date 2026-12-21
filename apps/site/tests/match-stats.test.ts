import { describe, expect, test } from 'bun:test'
import { matchPlayersOf } from '../src/components/match/match-players'
import { readMatchStory } from '../src/components/match/page/match-story'
import { bestStringOf, readMatchNumbers } from '../src/components/match/page/stats/match-numbers'
import { readInsights } from './match-fixtures'

const insights = readInsights('duel-a')
const story = readMatchStory(insights)
const players = matchPlayersOf(insights)

describe('the match in numbers', () => {
  test("holds each player's own number and the most of them", () => {
    const { rows, most } = readMatchNumbers(players, story)
    const numbers = rows.map((row) => row.numbers)
    const dealt = players.map(({ player }) => player.damageDealt)

    expect(numbers.map(({ damage }) => damage)).toEqual(dealt)
    expect(most.damage).toBe(Math.max(...dealt))
    expect(numbers.map(({ kos }) => kos.length)).toEqual(players.map(({ player }) => player.kos))
  })

  test('counts a string only from its second hit', () => {
    for (const { slot } of players) {
      const best = bestStringOf(story, slot)
      const own = story.openings.filter((opening) => opening.attacker === slot && opening.hits.length > 1)

      expect(best?.damage ?? 0).toBe(Math.max(0, ...own.map((opening) => opening.damage)))
    }
  })

  test('adds what a string did to a second enemy, and leaves out what came after it', () => {
    const [first] = story.openings

    if (!first) {
      throw new Error('the fixture has no opening')
    }

    const hits = [1, 2].map((damage) => ({ code: 'dsig', weapon: 'Fists', damage, offsetMs: 0, isTrue: false }))
    const opening = { ...first, attacker: 1, target: 2, startMs: 1000, endMs: 3000, damage: 60, hits }

    const openings = [
      opening,
      { ...opening, target: 4, startMs: 2000, damage: 50 },
      { ...opening, target: 4, startMs: 5000, endMs: 6000, damage: 70 },
    ]

    expect(bestStringOf({ ...story, openings }, 1)).toEqual({ opening, targets: [2, 4], damage: 110 })
  })
})

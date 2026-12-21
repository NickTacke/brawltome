import { describe, expect, test } from 'bun:test'
import { matchPlayersOf } from '../src/components/match/match-players'
import { killingHitsOf, readMatchStory } from '../src/components/match/page/match-story'
import type { MatchReplay } from '../src/components/match/page/replay/match-replay'
import { bestStringOf, readMatchNumbers } from '../src/components/match/page/stats/match-numbers'
import { killDiOf, readStockEnds } from '../src/components/match/page/stats/stock-ends'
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

describe('the stocks', () => {
  test('end in the KO that took them, with the string that did', () => {
    const ends = players.flatMap((player) => readStockEnds(player, story))
    const taken = ends.filter((end) => end.ko !== null)

    expect(taken).toHaveLength(story.kos.length)
    expect(taken.every((end) => end.hits.length > 0)).toBe(true)
  })

  test('name the one move when no opening is credited', () => {
    const [ko] = story.kos

    if (!ko) {
      throw new Error('the fixture has no KO')
    }

    expect(killingHitsOf({ ...ko, opening: null, code: 'sair', weapon: 'Sword' })).toMatchObject([
      { code: 'sair', weapon: 'Sword' },
    ])
  })

  test('say how the player held the stick on the hit that sent them out', () => {
    const [ko] = story.kos

    if (!ko) {
      throw new Error('the fixture has no KO')
    }

    const launch = { step: 101, victim: ko.victim, di: 'in' }

    const replayOf = (launches: unknown) =>
      ({ source: { startStep: 0, stepMs: 10, launches } }) as unknown as MatchReplay

    const own = { ...ko, flightFromMs: 1000 }

    expect(killDiOf(own, replayOf([{ ...launch, step: 50, di: 'out' }, launch]))).toBe('in')
    expect(killDiOf(own, replayOf([{ ...launch, victim: 99 }]))).toBeNull()
    expect(killDiOf(own, replayOf(null))).toBeNull()
  })
})

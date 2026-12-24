import { describe, expect, test } from 'bun:test'
import { momentClock } from '../src/components/match/match-format'
import { scoreOf } from '../src/components/match/page/header/score'
import { readMatchStory } from '../src/components/match/page/match-story'
import { timeAfterKey } from '../src/components/match/page/timeline/timeline-place'
import { readInsights } from './match-fixtures'

const story = readMatchStory(readInsights('duel-a'))

describe('the score', () => {
  test("is the stocks each side took, the winners' first", () => {
    expect(scoreOf(story)).toEqual({ won: 3, lost: 1, isDraw: false })
  })

  test('counts a team together', () => {
    const team = readMatchStory(readInsights('doubles-a'))
    const score = scoreOf(team)

    expect((score?.won ?? 0) + (score?.lost ?? 0)).toBe(team.kos.length)
    expect(score?.won ?? 0).toBeGreaterThan(score?.lost ?? 0)
  })

  test('is left out when the replay names no winner', () => {
    const sides = story.sides.map((side) => ({ ...side, isWinner: false }))

    expect(scoreOf({ ...story, sides })).toBeNull()
  })
})

describe('the timeline', () => {
  test('moves by a second with the arrows and stays within the match', () => {
    expect(timeAfterKey('ArrowRight', 5000, 60_000)).toBe(6000)
    expect(timeAfterKey('ArrowLeft', 400, 60_000)).toBe(0)
    expect(timeAfterKey('End', 400, 60_000)).toBe(60_000)
    expect(timeAfterKey('a', 400, 60_000)).toBeNull()
  })

  test('shows the second it is in', () => {
    expect(momentClock(59_900)).toBe('0:59')
    expect(momentClock(125_000)).toBe('2:05')
  })
})

import { describe, expect, test } from 'bun:test'
import type { ReplayTimelineInput } from '@brawltome/replay-core'
import { stanceStepOf } from '../src/components/match/page/below/stance'
import { readTeamKoMatch } from './match-fixtures'

type Run = ReplayTimelineInput['state'][number]['animation'][number]

const { timeline: fixture } = readTeamKoMatch()
const [first, second] = fixture.state

if (!first || !second) {
  throw new Error('the fixture has two players')
}

const animations = [
  { class: 'a__KickAnimation', name: 'Run' },
  { class: 'a__SwordAnimation', name: 'Ready' },
  { class: 'a__KickAnimation', name: 'Ready' },
]

// a match in which the first player does these and the second never stands with nothing in hand
function matchWith(runs: Run[]): ReplayTimelineInput {
  const state = [
    { ...first, animation: runs },
    { ...second, animation: [[0, 1, 0, 0.4] satisfies Run] },
  ]

  return { ...fixture, animations, state }
}

describe('the step a player is drawn standing at', () => {
  test('is the first at which they stand with nothing in hand', () => {
    const source = matchWith([
      [0, 0, 0, 1],
      [40, 1, 0, 0.4],
      [90, 2, 0.4, 0.4],
      [300, 2, 0, 0.4],
    ])

    expect(stanceStepOf(source, first.slot)).toBe(90)
  })

  test('is one that begins at the first picture of the pose, so everybody is drawn alike', () => {
    const source = matchWith([
      [20, 2, 7, 0.4],
      [300, 2, 0, 0.4],
    ])

    expect(stanceStepOf(source, first.slot)).toBe(300)
  })

  test('is none for a player who only stands with a weapon, or was not drawn at all', () => {
    const source = matchWith([[0, null, 0, 0]])

    expect(stanceStepOf(source, first.slot)).toBeNull()
    expect(stanceStepOf(source, second.slot)).toBeNull()
  })

  test('is none for a slot that is not in the match', () => {
    expect(stanceStepOf(matchWith([]), 99)).toBeNull()
  })
})

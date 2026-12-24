import { describe, expect, test } from 'bun:test'
import type { Look } from '@brawltome/game-core'
import type { Match } from '@brawltome/match-drawing'
import { createBetweenSteps, joinSteps } from '../src/picture/between-steps'
import { createLookReader } from '../src/picture/match-of-look'
import { lookAt } from './support/look'

const names = {
  cameraBounds: { x: 0, y: 0, width: 100, height: 100 },
  animations: [
    ['a__Hammer', 'Ready'],
    ['a__Sword', 'Ready'],
  ] satisfies Look['animations'],
  objectAnimations: [],
  objectLooks: [],
  bytes: {},
}

const reader = createLookReader(names, [
  { slot: 1, name: 'One' },
  { slot: 2, name: 'Two' },
])

const matchAt = (step: number, x: number) => reader.matchOf(lookAt({ step, players: { '1': { x } } }))
const xsOf = (match: Match | undefined) => match?.source.positions.slots.find(({ slot }) => slot === 1)?.x

describe('a step of the game', () => {
  const shownBy = (match: Match) => match.source.state[0].animation

  test("is drawn with the art's own number for an animation, not the step's", () => {
    expect(shownBy(matchAt(5, 0))).toEqual([[5, 1, 0, 1]])
  })

  test('keeps the picture before it when an animation has no art', () => {
    const unknown = lookAt({ step: 6, animations: [['a__Sword', 'Nobody drew this']] })

    expect(shownBy(reader.matchOf(unknown, { before: matchAt(5, 0) }))).toEqual([[6, 1, 0, 1]])
    expect(shownBy(reader.matchOf(unknown))).toEqual([[6, null, 0, 0]])
  })
})

describe('between two steps', () => {
  test('a player moves in a line, and a jump to another place is no movement', () => {
    expect(xsOf(joinSteps(matchAt(5, 0), matchAt(7, 100), reader.matchFrom))).toEqual([0, 50, 100])
    expect(xsOf(joinSteps(matchAt(5, 0), matchAt(6, 900), reader.matchFrom))).toEqual([900, 900])
  })

  test('steps far apart or out of order are no movement', () => {
    expect(joinSteps(matchAt(5, 0), matchAt(60, 0), reader.matchFrom)).toBeUndefined()
    expect(joinSteps(matchAt(60, 0), matchAt(5, 0), reader.matchFrom)).toBeUndefined()
  })

  test('the picture goes on with the time, up to the newest step', () => {
    const between = createBetweenSteps(reader.matchFrom)

    expect(between.at(0, 1)).toBeUndefined()

    between.add(matchAt(5, 0), { askedAt: 1000, arrivedAt: 1000, owed: 0 })
    between.add(matchAt(6, 100), { askedAt: 1016, arrivedAt: 1016, owed: 0 })

    expect(between.at(1016, 1)?.step).toBe(5)
    expect(between.at(1024, 1)?.step).toBe(5.5)
    expect(between.at(1024, 0.5)?.step).toBe(5.25)
    expect(between.at(5000, 1)?.step).toBe(6)
  })
})

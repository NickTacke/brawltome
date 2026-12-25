import { describe, expect, test } from 'bun:test'
import type { Look } from '@brawltome/game-core'
import type { Match } from '@brawltome/match-drawing'
import type { LineObject, ReplayPlayerState } from '@brawltome/replay-core'
import { objectsAt, poseAt } from '@brawltome/replay-core'
import { createBetweenSteps, joinSteps } from '../src/picture/between-steps'
import { createLookReader } from '../src/picture/match-of-look'
import { lookAt } from './support/look'

const names = {
  cameraBounds: { x: 0, y: 0, width: 100, height: 100 },
  animations: [
    ['a__Hammer', 'Ready'],
    ['a__Sword', 'Ready'],
  ] satisfies Look['animations'],
  objectAnimations: [['a__Thrown', 'Fly']] satisfies Look['animations'],
  objectLooks: [],
  bytes: {},
}

const reader = createLookReader(names, [
  { slot: 1, name: 'One' },
  { slot: 2, name: 'Two' },
])

const matchAt = (step: number, x: number) => reader.matchOf(lookAt({ step, players: { '1': { x } } }))

// the frame it shows is the step it is of
const objectAt = (step: number, { owner, x }: { owner: number; x: number }): LineObject => ({
  from: 3,
  to: step + 2,
  owner,
  file: 'Items.swf',
  class: 'a__Thrown',
  animation: [[step, 0, step, 0]],
  transform: [[step, 1, 0, 0, 1, x, 0]],
})

const matchWith = (step: number, objects: LineObject[]) =>
  reader.matchOf({ ...lookAt({ step }), objectAnimations: [['a__Thrown', 'Fly']], objects })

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

  test('how a player looks is the newer step at once', () => {
    const ready = reader.matchOf(lookAt({ step: 5, players: { '1': { animation: [[5, 0, 3, 0]] } } }))
    const hurt = lookAt({ step: 6, players: { '1': { animation: [[6, 0, 9, 0]], damage: 20, hitstun: true } } })
    const joined = joinSteps(ready, reader.matchOf(hurt), reader.matchFrom)

    expect(joined && poseAt(joined.timeline, 1, 5)?.frame).toBe(9)
    expect(joined?.source.state[0]).toMatchObject({ damage: [[5, 20]], hitstun: [[5, true]] })
  })

  test('an object moves in a line, a new one shows at once and one that is gone is gone', () => {
    const joined = joinSteps(
      matchWith(5, [objectAt(5, { owner: 1, x: 0 }), objectAt(5, { owner: 2, x: 0 })]),
      matchWith(6, [objectAt(6, { owner: 1, x: 100 }), objectAt(6, { owner: 3, x: 40 })]),
      reader.matchFrom,
    )

    const shown = joined ? objectsAt(joined.timeline, 5.5) : []

    expect(shown.map(({ owner, matrix, frame }) => [owner, matrix[4], frame])).toEqual([
      [1, 50, 6],
      [3, 40, 6],
    ])
  })

  test('everything but the places is the newer step from the start, also a few steps later', () => {
    const looksAt = (step: number): ReplayPlayerState => ({
      slot: 1,
      animation: [[step, 1, 9, 0]],
      status: [[step, 'held']],
      damage: [[step, 20]],
      weapon: [[step, 'Sword']],
      facingRight: [[step, false]],
      hitstun: [[step, true]],
      airJumpsUsed: [[step, 2]],
      invulnerable: [[step, true]],
      afterRespawn: [[step, true]],
      lastHit: [[step, 7]],
      look: [[step, 3]],
      order: [[step, 4]],
    })

    const thrown: LineObject = { ...objectAt(8, { owner: 1, x: 40 }), from: 8, alpha: [[8, 0.5]], order: [[8, 2]] }
    const after = reader.matchFrom({ ...matchWith(8, [thrown]).source, state: [looksAt(8)] })
    const joined = joinSteps(matchAt(5, 0), after, reader.matchFrom)

    expect(joined?.source.state).toEqual([looksAt(5)])
    expect(joined && objectsAt(joined.timeline, 5)).toEqual(objectsAt(after.timeline, 8))
  })

  test('a thrown weapon that turns over never gets flat on the way', () => {
    const turned: LineObject = { ...objectAt(6, { owner: 1, x: 100 }), transform: [[6, -1, 0, 0, 1, 100, 0]] }
    const joined = joinSteps(matchWith(5, [objectAt(5, { owner: 1, x: 0 })]), matchWith(6, [turned]), reader.matchFrom)

    expect(joined && objectsAt(joined.timeline, 5.5)[0].matrix).toEqual([-1, 0, 0, 1, 50, 0])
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

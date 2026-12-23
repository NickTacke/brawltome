import { describe, expect, test } from 'bun:test'
import type { ObjectPose, Timeline } from '../src/index.ts'
import { drawOrderAt } from '../src/index.ts'

type Order = Array<[number, number]>

const timelineOf = (orders: Record<string, Order | undefined>): Pick<Timeline, 'state'> => ({
  state: Object.fromEntries(Object.entries(orders).map(([slot, order]) => [slot, { order, animation: [] }])),
})

const objectOf = (index: number, given: Partial<ObjectPose> = {}): ObjectPose => ({
  index,
  animationIndex: 0,
  frame: 0,
  look: '-',
  matrix: [1, 0, 0, 1, 0, 0],
  alpha: 1,
  behind: false,
  owner: null,
  ...given,
})

// a player as their slot, an object as its index after a letter
const namesOf = (...given: Parameters<typeof drawOrderAt>) =>
  drawOrderAt(...given).map(({ slot, object }) => (object ? `o${object.index}` : String(slot)))

describe('drawOrderAt', () => {
  const timeline = timelineOf({
    1: [
      [0, 2],
      [100, 6],
    ],
    2: [[0, 4]],
  })

  test('puts an object between two players', () => {
    const objects = [objectOf(0, { order: 5 }), objectOf(1, { order: 3 }), objectOf(2, { order: 1 })]

    expect(namesOf(timeline, 99, objects)).toEqual(['o2', '1', 'o1', '2', 'o0'])
  })

  test('has a player over the others from the step the game put them there', () => {
    const objects = [objectOf(0, { order: 5 })]

    expect(namesOf(timeline, 99.9, objects)).toEqual(['1', '2', 'o0'])
    expect(namesOf(timeline, 100, objects)).toEqual(['2', 'o0', '1'])
    expect(namesOf(timeline, 99, objects)).toEqual(['1', '2', 'o0'])
  })

  test("goes by what is behind the players when the replay doesn't record the order", () => {
    const objects = [objectOf(0), objectOf(1, { behind: true }), objectOf(2), objectOf(3, { behind: true })]
    const older = timelineOf({ 10: undefined, 2: [] })

    expect(namesOf(older, 50, objects)).toEqual(['o1', 'o3', '2', '10', 'o0', 'o2'])
  })
})

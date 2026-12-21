import { describe, expect, test } from 'bun:test'
import { closeUpView, flightView, pathInView, spacedIndexes } from '../src/components/match/page/replay/framing'
import { endOnBlastLine } from '../src/components/match/page/replay/ko-exits'

function holds(view: { x: number; y: number; width: number; height: number }, point: { x: number; y: number }) {
  return point.x >= view.x && point.x <= view.x + view.width && point.y >= view.y && point.y <= view.y + view.height
}

describe('an opening picture', () => {
  test('a close-up holds both players, head to feet, in the asked shape', () => {
    const attacker = { x: 100, y: 500 }
    const victim = { x: 900, y: 200 }
    const view = closeUpView([attacker, victim], 4 / 3)

    expect(view.width / view.height).toBeCloseTo(4 / 3, 5)
    expect(holds(view, attacker)).toBe(true)
    expect(holds(view, { x: victim.x, y: victim.y - 260 })).toBe(true)
  })

  test('players standing on each other still get some stage around them', () => {
    const view = closeUpView([{ x: 0, y: 0 }], 4 / 3)

    expect(view.width).toBe(1150)
  })

  test('a flight keeps the first spot and then one each time the player has moved far enough', () => {
    const path = [0, 100, 250, 320, 700, 710, 1100].map((x) => ({ x, y: 0 }))

    expect(spacedIndexes(path, 300, 9)).toEqual([0, 3, 4, 6])
  })

  test('a long path is thinned to what a picture can show', () => {
    const path = Array.from({ length: 40 }, (_, index) => ({ x: index * 400, y: 0 }))
    const kept = spacedIndexes(path, 300, 9)

    expect(kept.length).toBeLessThanOrEqual(9)
    expect(kept[0]).toBe(0)
  })
})

describe('a KO picture', () => {
  const path = Array.from({ length: 21 }, (_, index) => ({ x: index * 200, y: 0 }))

  test('leaves room on the side they fly to, with the hit still in it', () => {
    const view = flightView(path, 1600, 2)

    expect(view).toMatchObject({ width: 1600, height: 800 })
    expect(view.x).toBeLessThan(0)
    expect(-view.x).toBeLessThan(view.width / 2)
  })

  test('follows the flight up to where it leaves the frame', () => {
    const seen = pathInView(path, { x: -100, y: -400, width: 1000, height: 800 })

    expect(seen.at(-1)?.x).toBe(1200)
    expect(pathInView(path.slice(0, 3), { x: -100, y: -400, width: 1000, height: 800 })).toHaveLength(3)
  })
})

describe('a KO way out', () => {
  const blast = { x: -1000, y: -1000, width: 2000, height: 2000 }

  test('goes on the way it was heading, up to the blast line', () => {
    const path = [
      { x: 0, y: 0 },
      { x: 200, y: -50 },
      { x: 400, y: -100 },
    ]

    expect(endOnBlastLine(path, blast)).toEqual({ x: 1000, y: -250 })
  })

  test('ends where the player stood still', () => {
    expect(endOnBlastLine([{ x: 5, y: 5 }], blast)).toEqual({ x: 5, y: 5 })
    expect(endOnBlastLine([], blast)).toBeNull()
  })
})

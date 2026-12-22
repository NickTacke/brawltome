import { describe, expect, test } from 'bun:test'
import { closeUpView } from '../src/components/match/page/replay/framing'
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

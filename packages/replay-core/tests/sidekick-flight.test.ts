import { describe, expect, test } from 'bun:test'
import type { Rect } from '../src/index.ts'
import type { Flight } from '../src/sidekick-flight.ts'
import { flightAnywhereIn, waitOneStep } from '../src/sidekick-flight.ts'

const area: Rect = { x: -400, y: -300, width: 800, height: 200 }

// in turn how far along the area its next target is, sideways and down, and how much of the longest pause it takes
const chances = (...values: number[]) => {
  const left = [...values]

  return () => left.shift() ?? 0
}

const waitingAt = (x: number, y = -200): Flight => ({ ...flightAnywhereIn(area, () => 0.5), x, y })

describe('a waiting sidekick', () => {
  test('drifts to its next target until its pause is over, then flies there', () => {
    // to 400, -300: 500 from the origin, so it flies for 3 seconds
    const random = chances(1, 0, 0.5)
    const drifting = waitOneStep(waitingAt(2), area, 0, random)

    // 0.75 of 500 of what is left, on each axis
    expect(drifting.x - 2).toBeCloseTo((400 - 2) * (0.75 / 500))
    expect(drifting.y + 200).toBeCloseTo(-100 * (0.75 / 500))
    expect(drifting.target).toEqual({ x: 400, y: -300, leavesMs: 3000, distance: 500 })

    const before = waitOneStep(drifting, area, 2999, random)
    const settingOff = waitOneStep(before, area, 3000, random)
    const halfway = waitOneStep(settingOff, area, 4500, random)
    const there = waitOneStep(halfway, area, 6000, random)

    expect(before.x - drifting.x).toBeCloseTo((400 - drifting.x) * (0.75 / 500))
    expect(settingOff).toMatchObject({ x: before.x, y: before.y })
    expect(halfway.x).toBeCloseTo((before.x + 400) / 2)
    expect(halfway.y).toBeCloseTo((before.y - 300) / 2)
    expect(there).toMatchObject({ x: 400, y: -300, isFacingLeft: false })
  })

  // a quarter of the way in time
  test.each([
    [0, 0.1464],
    [1, 0.0156],
    [2, 0.125],
    [3, 0.0625],
    [4, 0.0313],
    [5, 0.067],
    [-1, 0.0625],
  ])('that sets off from %d has gone %d of its way after a quarter of the time', (x, part) => {
    const random = chances(1, 0, 0)
    const settingOff = waitOneStep(waitingAt(x), area, 0, random)
    const flying = waitOneStep(settingOff, area, 750, random)

    expect((flying.x - x) / (400 - x)).toBeCloseTo(part)
  })

  test('never aims further than 600 away', () => {
    const wide: Rect = { ...area, x: -2000, width: 4000 }

    expect(waitOneStep(waitingAt(0), wide, 0, chances(1, 0, 0)).target?.x).toBe(600)
    expect(waitOneStep(waitingAt(0), wide, 0, chances(0, 0, 0)).target?.x).toBe(-600)
  })

  test('never aims further than 600 up or down', () => {
    const tall: Rect = { ...area, y: -2000, height: 4000 }

    expect(waitOneStep(waitingAt(0, 0), tall, 0, chances(0, 1, 0)).target?.y).toBe(600)
    expect(waitOneStep(waitingAt(0, 0), tall, 0, chances(0, 0, 0)).target?.y).toBe(-600)
  })

  test('picks its next target once it is there', () => {
    const random = chances(1, 0, 0, 0, 1, 0.5)
    const settingOff = waitOneStep(waitingAt(0), area, 0, random)
    const there = waitOneStep(settingOff, area, 3000, random)
    const next = waitOneStep(there, area, 3016, random)

    expect(there).toMatchObject({ x: 400, y: -300 })
    // the far end of its area is further than 600 away
    expect(next.target).toMatchObject({ x: -200, y: -100, leavesMs: 6016 })
  })

  test('comes back into its area faster than it drifts in it', () => {
    // to 400, -300
    const { x } = waitOneStep(waitingAt(1000), area, 0, chances(0, 0, 1))

    expect(x - 1000).toBeCloseTo((400 - 1000) * (10 / 500))
  })

  test('that just let go looks for its first target the way it faces', () => {
    const flightTo = (isFacingLeft: boolean) =>
      waitOneStep({ ...waitingAt(0), isReturning: true, isFacingLeft }, area, 0, chances(0.5, 0.5, 1)).target?.x

    expect(flightTo(false)).toBe(300)
    expect(flightTo(true)).toBe(-300)
  })

  test('that just let go aims inside its area', () => {
    const flight = { ...waitingAt(100), isReturning: true }

    expect(waitOneStep(flight, area, 0, chances(1, 0.5, 1)).target?.x).toBe(400)
    expect(waitOneStep({ ...flight, isFacingLeft: true }, area, 0, chances(1, 0.5, 1)).target?.x).toBe(-400)
  })

  test('that let go looks anywhere for its second target', () => {
    // it faces right, to 100, -300 first
    const random = chances(0.5, 0, 0, 0, 0, 0)
    const first = waitOneStep({ ...waitingAt(-200), isReturning: true }, area, 0, random)
    const second = waitOneStep(waitOneStep(first, area, 1900, random), area, 1916, random)

    expect(first.target?.x).toBe(100)
    expect(second.target?.x).toBe(-400)
  })

  test('shrinks to half its size and takes on the colour of the level, a little each step', () => {
    const own = { ...waitingAt(0), scale: 1, share: 0 }
    const later = waitOneStep(own, area, 0, chances(1, 0, 1))

    expect(later).toMatchObject({ scale: 0.995, share: 0.01 })
    expect(waitOneStep(waitingAt(0), area, 0, chances(1, 0, 1))).toMatchObject({ scale: 0.5, share: 1 })
  })
})

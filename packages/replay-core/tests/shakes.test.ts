import { describe, expect, test } from 'bun:test'
import { shakeAt } from '../src/index.ts'

const lengthAt = (shakes: Array<[number, number]>, step: number) => {
  const shake = shakeAt({ shakes }, step)

  return shake ? Math.hypot(shake.x, shake.y) : 0
}

describe('shakeAt', () => {
  test('moves the level one less each step, down to one on the last', () => {
    const shakes: Array<[number, number]> = [[100, 6]]

    expect(shakeAt({ shakes }, 99)).toBeUndefined()
    expect(lengthAt(shakes, 100)).toBeCloseTo(7)
    expect(lengthAt(shakes, 103)).toBeCloseTo(4)
    expect(lengthAt(shakes, 106)).toBeCloseTo(1)
    expect(shakeAt({ shakes }, 107)).toBeUndefined()
  })

  test('lasts as long as a strength that is no whole number allows', () => {
    expect(lengthAt([[100, 4.5]], 104)).toBeCloseTo(1.5)
    expect(shakeAt({ shakes: [[100, 4.5]] }, 105)).toBeUndefined()
  })

  test('goes on with a longer shake that starts during another', () => {
    const shakes: Array<[number, number]> = [
      [100, 6],
      [103, 20],
    ]

    expect(lengthAt(shakes, 102)).toBeCloseTo(5)
    expect(lengthAt(shakes, 103)).toBeCloseTo(21)
    expect(lengthAt(shakes, 123)).toBeCloseTo(1)
  })

  test('gives a step the same shake each time, and the parts of a step too', () => {
    const timeline = { shakes: [[100, 20]] as Array<[number, number]> }

    expect(shakeAt(timeline, 105)).toEqual(shakeAt(timeline, 105))
    expect(shakeAt(timeline, 105.9)).toEqual(shakeAt(timeline, 105))
  })

  test('goes every way, not along a line', () => {
    const quarters = new Set<string>()

    for (let step = 100; step <= 140; step += 1) {
      const shake = shakeAt({ shakes: [[100, 40]] }, step)

      quarters.add(`${Math.sign(shake?.x ?? 0)} ${Math.sign(shake?.y ?? 0)}`)
    }

    expect(quarters.size).toBe(4)
  })

  test('is still without shakes', () => {
    expect(shakeAt({}, 100)).toBeUndefined()
  })
})

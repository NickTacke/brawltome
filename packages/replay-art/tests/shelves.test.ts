import { expect, test } from 'bun:test'
import type { Place, Size } from '../src/shelves.ts'
import { shelvesOf } from '../src/shelves.ts'

const GAP = 2

const isApart = (one: Size & Place, other: Size & Place) =>
  one.left + one.width + GAP <= other.left ||
  other.left + other.width + GAP <= one.left ||
  one.top + one.height + GAP <= other.top ||
  other.top + other.height + GAP <= one.top

// sizes from 1 by 1 to 60 by 90, always the same ones
const sizes = Array.from({ length: 200 }, (_, n) => ({ n, width: 1 + ((n * 37) % 60), height: 1 + ((n * 53) % 90) }))

test('every item is on it once, in its own size, with room to the others and to the edges', () => {
  const { width, height, placed } = shelvesOf(sizes, GAP)

  expect(placed.map(({ left: _, top: __, ...size }) => size).sort((one, other) => one.n - other.n)).toEqual(sizes)

  for (const [index, item] of placed.entries()) {
    expect(Math.min(item.left, item.top)).toBeGreaterThanOrEqual(GAP)
    expect(item.left + item.width + GAP).toBeLessThanOrEqual(width)
    expect(item.top + item.height + GAP).toBeLessThanOrEqual(height)
    expect(placed.slice(index + 1).every((other) => isApart(item, other))).toBe(true)
  }
})

test('little of it stays empty', () => {
  const { width, height } = shelvesOf(sizes, GAP)
  const needed = sizes.reduce((sum, size) => sum + (size.width + GAP) * (size.height + GAP), 0)

  expect((width * height) / needed).toBeLessThan(1.2)
})

test('one long item fits, and so does nothing', () => {
  expect(shelvesOf([{ width: 300, height: 1 }], GAP)).toMatchObject({ width: 304, height: 5 })
  expect(shelvesOf([], GAP).placed).toEqual([])
})

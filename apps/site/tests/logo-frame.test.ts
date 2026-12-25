import { describe, expect, test } from 'bun:test'
import { fireEdge, tailEdge } from '../src/components/logo/flame-edges'
import { logoFrameAt } from '../src/components/logo/logo-frame'

type Place = [x: number, y: number]

const minute = Array.from({ length: 241 }, (_, index) => logoFrameAt(index / 4))

// the corners of the sword's glow that the fire comes closest to
const swordCorners: Place[] = [
  [187, 184],
  [201.5, 147],
  [219, 116],
  [256.5, 110],
  [294, 116],
  [311.5, 147],
  [326, 181.5],
]

function placesOf(path: string): Place[] {
  return path
    .slice(1, -1)
    .split('L')
    .map((place) => place.split(' ').map(Number) as Place)
}

function isInside([x, y]: Place, edge: Place[]): boolean {
  const crossings = edge.filter(([fromX, fromY], index) => {
    const [toX, toY] = edge[(index + 1) % edge.length] ?? [0, 0]

    return fromY > y !== toY > y && x < ((toX - fromX) * (y - fromY)) / (toY - fromY) + fromX
  })

  return crossings.length % 2 === 1
}

describe('the moving logo', () => {
  test('starts as the still logo', () => {
    const { fire, tail, bookY, swordY } = logoFrameAt(0)

    expect(placesOf(fire)).toEqual(fireEdge.map(([x, y]) => [x, y]))
    expect(placesOf(tail)).toEqual(tailEdge.map(([x, y]) => [x, y]))
    expect([bookY, swordY]).toEqual([0, 0])
  })

  test('has only whole outlines', () => {
    const outlines = minute.flatMap(({ fire, spark, tail, light }) => [fire, spark, tail, light])

    expect(outlines.filter((outline) => /NaN|Infinity|undefined/.test(outline))).toEqual([])
  })

  test('keeps the fire around the sword with room to spare', () => {
    const rooms = minute.flatMap(({ fire, bookY, swordY }) => {
      const edge = placesOf(fire)

      return swordCorners.map(([x, y]) => {
        const corner: Place = [x, y + bookY + swordY]
        const room = Math.min(...edge.map(([edgeX, edgeY]) => Math.hypot(edgeX - corner[0], edgeY - corner[1])))

        return isInside(corner, edge) ? room : -room
      })
    })

    expect(Math.min(...rooms)).toBeGreaterThan(10)
  })

  test('floats a little, and the sword stays with the book', () => {
    expect(Math.max(...minute.map(({ bookY }) => Math.abs(bookY)))).toBeLessThanOrEqual(2.5)
    expect(Math.max(...minute.map(({ swordY }) => Math.abs(swordY)))).toBeLessThan(1)
  })
})

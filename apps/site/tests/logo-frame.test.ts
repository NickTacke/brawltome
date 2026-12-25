import { describe, expect, test } from 'bun:test'
import { fireEdge, lightEdge, tailEdge } from '../src/components/logo/flame-edges'
import { logoFrameAt } from '../src/components/logo/logo-frame'

type Place = [x: number, y: number]

const minute = Array.from({ length: 241 }, (_, index) => logoFrameAt(index / 4))
// where the crown's hook and the right flame come closest in the first twenty minutes
const tightestScoop = logoFrameAt(765.7)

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
    const { fire, tail, light, bookY, swordY } = logoFrameAt(0)

    expect(placesOf(fire)).toEqual(fireEdge.map(([x, y]) => [x, y]))
    expect(placesOf(tail)).toEqual(tailEdge.map(([x, y]) => [x, y]))
    expect(placesOf(light)).toEqual(lightEdge.map(([x, y]) => [x, y]))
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

  test('stretches its flames upwards, and never far to a side', () => {
    const moves = minute.flatMap(({ fire, bookY }) =>
      placesOf(fire).map(([x, y], index) => {
        const [restX, restY] = fireEdge[index] ?? [0, 0]

        return { aside: Math.abs(x - restX), up: restY - (y - bookY) }
      }),
    )

    const highest = Math.max(...moves.map(({ up }) => up))

    expect(highest).toBeGreaterThan(22)
    expect(highest).toBeLessThan(30)
    expect(Math.min(...moves.map(({ up }) => up))).toBeGreaterThan(-6)
    expect(Math.max(...moves.map(({ aside }) => aside))).toBeLessThan(18)
  })

  test('keeps the scoops between its flames open', () => {
    // the left flame's end against the crown's side, and the crown's hook against the right flame's end
    const gaps = [...minute, tightestScoop].map(({ fire }) => {
      const edge = placesOf(fire)

      const gapBetween = (from: number, to: number) => {
        const [[fromX, fromY] = [0, 0], [toX, toY] = [0, 0]] = [edge[from], edge[to]]

        return Math.hypot(fromX - toX, fromY - toY)
      }

      return Math.min(gapBetween(69, 96), gapBetween(180, 215))
    })

    expect(Math.min(...gaps)).toBeGreaterThan(10)
  })

  test('floats a little, and the sword stays with the book', () => {
    const farthest = Math.max(...minute.map(({ bookY }) => Math.abs(bookY)))

    expect(farthest).toBeGreaterThan(2.8)
    expect(farthest).toBeLessThanOrEqual(3.2)
    expect(Math.max(...minute.map(({ swordY }) => Math.abs(swordY)))).toBeLessThan(1)
  })
})

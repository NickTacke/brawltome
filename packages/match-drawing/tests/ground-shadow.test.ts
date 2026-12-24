import { expect, test } from 'bun:test'
import { drawGroundShadow } from '../src/brawltome-art/ground-shadow'
import { ellipsesOf, fakeContext, fillsOf } from './support/fake-canvas'

test('is a flat ellipse along a slope, from its left end to its right one, its top lifted off the ground', () => {
  const ctx = fakeContext({ width: 100, height: 100 } as HTMLCanvasElement)

  drawGroundShadow(ctx, {
    fromX: 100,
    fromY: 59,
    toX: 160,
    toY: 139,
    height: 10,
    lift: 9,
    alpha: 0.4,
    scale: 1,
    step: 1,
  })

  // 3, 4, 5: the ground runs 100 units down a slope of 0.6 across and 0.8 down. its middle lies 5 off the slope's line
  const [ellipse] = ellipsesOf(ctx)

  expect(ellipse?.x).toBeCloseTo(100 + 50 * 0.6 - 5 * 0.8)
  expect(ellipse?.y).toBeCloseTo(50 + 50 * 0.8 + 5 * 0.6)
  expect([ellipse?.radiusX, ellipse?.radiusY]).toEqual([50, 5])
  expect(fillsOf(ctx)).toEqual([{ color: '#000000', alpha: 0.4 }])
})

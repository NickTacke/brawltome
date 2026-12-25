import { describe, expect, test } from 'bun:test'
import type { Matrix } from '@brawltome/replay-core'
import { namePointOf, nameScaleOf, stackNames } from '../src/draw/draw-names'

describe('the names over players', () => {
  const pose = { animationIndex: 0, frame: 0, facingRight: true, x: 100, y: 1000, weapon: 'Unarmed' }
  const place = { levelToCanvas: [0.5, 0, 0, 0.5, 10, 20] as Matrix, scale: 0.5 }

  const bubbleAt = (y: number) => ({
    slot: '1',
    x: 100,
    y,
    radius: 50,
    angle: 0,
    alpha: 1,
    player: { x: 100, y },
    zoom: 1,
  })

  test('grow and shrink with the camera, down to letters of 11 px', () => {
    const scaleAt = (scale: number, pixelRatio: number) => nameScaleOf([scale, 0, 0, scale, 0, 0], pixelRatio)

    expect(scaleAt(1.2, 2)).toBe(1.2)
    expect(scaleAt(0.4, 1)).toBe(0.4)
    expect(scaleAt(0.1, 1)).toBeCloseTo(11 / 47)
    expect(scaleAt(0.1, 2)).toBeCloseTo(22 / 47)
  })

  test("sit over the head as high as the game's", () => {
    expect(namePointOf(pose, undefined, place)).toEqual({ x: 60, y: (1000 - 216) / 2 + 20 })
  })

  test('go over a bubble, and under one at the top edge', () => {
    const height = 38 / 2

    const over = { x: 60, y: (600 - 50 - 10) / 2 + 20, isUnderBubble: false }
    const under = { x: 60, y: (20 + 50 + 10) / 2 + 20 + height, isUnderBubble: true }

    expect(namePointOf(pose, bubbleAt(600), place)).toEqual(over)
    expect(namePointOf(pose, bubbleAt(20), place)).toEqual(under)
  })

  test('leave the picture with a player at the top edge', () => {
    expect(namePointOf({ ...pose, y: 150 }, undefined, place)).toEqual({ x: 60, y: (150 - 216) / 2 + 20 })
  })
})

test('names of players standing together stack, the lower one staying put', () => {
  const together = [
    { x: 100, y: 300, width: 80 },
    { x: 130, y: 310, width: 80 },
    { x: 400, y: 300, width: 80 },
  ]

  expect(stackNames(together, 40, 2).map((box) => box.y)).toEqual([310 - 40 - 2, 310, 300])
})

test('names leave the top of the picture together, neither pushed back onto the players', () => {
  const leaving = [
    { x: 100, y: -4, width: 80 },
    { x: 120, y: -10, width: 80 },
  ]

  expect(stackNames(leaving, 40, 2).map((box) => box.y)).toEqual([-4, -4 - 40 - 2])
})

test('a name passes every name in its way', () => {
  const pile = [
    { x: 100, y: 280, width: 80 },
    { x: 110, y: 300, width: 80 },
    { x: 120, y: 290, width: 80 },
  ]

  expect(stackNames(pile, 40, 2).map((box) => box.y)).toEqual([300 - 2 * 42, 300, 300 - 42])
})

test('a name under a bubble goes up past the name of a player in the level, not down onto their head', () => {
  const names = [
    { x: 100, y: 90, width: 80, isUnderBubble: true },
    { x: 120, y: 100, width: 80 },
  ]

  expect(stackNames(names, 40, 2).map((box) => box.y)).toEqual([100 - 42, 100])

  // also when the first in its way is under a bubble
  const pile = [
    { x: 100, y: 90, width: 80, isUnderBubble: true },
    { x: 110, y: 88, width: 80, isUnderBubble: true },
    { x: 120, y: 130, width: 80 },
  ]

  expect(stackNames(pile, 40, 2).map((box) => box.y)).toEqual([90, 90 - 42, 130])
})

test('names under bubbles at the top edge stack downwards, off the bubbles', () => {
  const underBubbles = [
    { x: 100, y: 90, width: 80, isUnderBubble: true },
    { x: 120, y: 90, width: 80, isUnderBubble: true },
  ]

  expect(stackNames(underBubbles, 40, 2).map((box) => box.y)).toEqual([90, 90 + 40 + 2])
})

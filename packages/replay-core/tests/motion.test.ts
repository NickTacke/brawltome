import { describe, expect, test } from 'bun:test'
import type { ReplayMotion } from '../src/index.ts'
import { positionAt, timelineFromReplay, velocityAt } from '../src/index.ts'
import { replayTimeline } from './replay-timeline-fixture.ts'

// player 1 from step 10: at 0, 1.5, none held, 40
const motion: ReplayMotion = {
  slot: 1,
  from: 10,
  x: [0, 15, null, 385],
  y: [-100, 0, null, 50],
  vx: [0, 390, null, 10_000],
  vy: [0, -250, null, 0],
  fastFall: [],
}

const timeline = timelineFromReplay({ ...replayTimeline(), motion: [motion] })

describe('positionAt', () => {
  test("is the api's place for the very step", () => {
    expect(positionAt(timeline, 1, 11)).toEqual({ x: 1.5, y: -10 })
    expect(positionAt(timeline, 1, 13)).toEqual({ x: 40, y: -5 })
  })

  test('lies between two steps at a fraction of one', () => {
    expect(positionAt(timeline, 1, 10.5)).toEqual({ x: 0.75, y: -10 })
  })

  test('reads the samples for a step or a player without motion', () => {
    expect(positionAt(timeline, 1, 12)).toEqual({ x: 20, y: 0 })
    expect(positionAt(timeline, 1, 25)).toEqual({ x: 150, y: 0 })
    expect(positionAt(timeline, 2, 11)).toEqual({ x: 900, y: -50 })
  })
})

describe('velocityAt', () => {
  test("is the api's, in level units per 1/24 s", () => {
    expect(velocityAt(timeline, 1, 11)).toEqual({ x: 3.9, y: -2.5 })
  })

  test('is how far a player moved over the last step without motion', () => {
    const velocity = velocityAt(timelineFromReplay(replayTimeline()), 1, 25)

    // 10 units in a step of 16 ms
    expect(velocity?.x).toBeCloseTo(26.04, 2)
    expect(velocity?.y).toBe(0)
  })
})

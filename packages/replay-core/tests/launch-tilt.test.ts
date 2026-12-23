import { describe, expect, test } from 'bun:test'
import type { Timeline } from '../src/index.ts'
import { poseAt } from '../src/index.ts'

type Flight = { animation?: string; hitstun?: boolean; facingRight?: boolean; vx: number; vy: number }

const launched = ({ animation = 'HitReactLaunch', hitstun = true, facingRight = true, vx, vy }: Flight): Timeline => ({
  stepMs: 16,
  startStep: 0,
  endStep: 100,
  animations: [['a__Animation', animation]],
  positions: { every: 4, '1': { from: 0, x: [0], y: [0] } },
  motion: { '1': { from: 0, x: [500], y: [300], velocityX: [vx], velocityY: [vy] } },
  state: {
    '1': { animation: [[0, 0, 0, 1]], hitstun: [[0, hitstun]], facingRight: [[0, facingRight]] },
  },
})

const poseOf = (flight: Flight) => poseAt(launched(flight), '1', 0)

describe("a launched player's tilt", () => {
  test('lies along the way they fly, about their middle, with the back to it', () => {
    // straight down, facing left: the art flies to the right, so a quarter turn clockwise
    const falling = poseOf({ facingRight: false, vx: 0, vy: 100 })

    expect(falling?.tilt?.angle).toBeCloseTo(Math.PI / 2)
    expect(falling?.tilt?.x).toBeCloseTo(0)
    expect(falling?.tilt?.y).toBeCloseTo(-105)
  })

  test('is no turn for a player facing right who flies to the left', () => {
    const tilt = poseOf({ vx: -100, vy: 0 })?.tilt

    expect(Math.cos(tilt?.angle ?? 0)).toBeCloseTo(1)
    expect([tilt?.x, tilt?.y]).toEqual([25, -80])
  })

  test('ends at a speed of 50', () => {
    expect(poseOf({ vx: 30, vy: 40 })?.tilt).toBeUndefined()
    expect(poseOf({ vx: 31, vy: 40 })?.tilt).toBeDefined()
  })

  test("is unknown without the api's motion", () => {
    const timeline = launched({ vx: 100, vy: 0 })

    expect(poseAt({ ...timeline, motion: undefined }, '1', 0)).toBeDefined()
    expect(poseAt({ ...timeline, motion: undefined }, '1', 0)?.tilt).toBeUndefined()
  })

  test('is only for the launch animation in hitstun, and leaves the position alone', () => {
    expect(poseOf({ animation: 'Fall', vx: 100, vy: 0 })?.tilt).toBeUndefined()
    expect(poseOf({ hitstun: false, vx: 100, vy: 0 })?.tilt).toBeUndefined()
    expect(poseOf({ vx: 100, vy: 0 })).toMatchObject({ x: 500, y: 300 })
  })
})

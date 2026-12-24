import { describe, expect, test } from 'bun:test'
import type { ReplayLaunch, Timeline } from '../src/index.ts'
import { poseAt } from '../src/index.ts'

type Flight = {
  animation?: string
  hitstun?: boolean
  inAir?: boolean
  facingRight?: boolean
  vx: number
  vy: number
}

const launched = ({
  animation = 'HitReactLaunch',
  hitstun = true,
  inAir = true,
  facingRight = true,
  vx,
  vy,
}: Flight): Timeline => ({
  stepMs: 16,
  startStep: 0,
  endStep: 100,
  animations: [['a__Animation', animation]],
  positions: { every: 4, '1': { from: 0, x: [0], y: [0] } },
  motion: { '1': { from: 0, x: [500], y: [300], velocityX: [vx], velocityY: [vy] } },
  state: {
    '1': {
      animation: [[0, 0, 0, 1]],
      hitstun: [[0, hitstun]],
      inAir: [[0, inAir]],
      facingRight: [[0, facingRight]],
    },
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

  test('is only for hitstun, and leaves the position alone', () => {
    expect(poseOf({ hitstun: false, vx: 100, vy: 0 })?.tilt).toBeUndefined()
    expect(poseOf({ vx: 100, vy: 0 })).toMatchObject({ x: 500, y: 300 })
  })

  test("is the same for a legend's own launch animation, and one shown over it", () => {
    const { tilt } = poseOf({ vx: 100, vy: 20 }) ?? {}

    expect(tilt).toBeDefined()

    for (const animation of ['HitReactLaunchFionaBoots', 'FirstPickUp', 'Fall']) {
      expect(poseOf({ animation, vx: 100, vy: 20 })?.tilt).toEqual(tilt)
    }
  })

  test("is none for a hit that doesn't send them flying or a grab, whoever's they are", () => {
    for (const animation of ['HitReact', 'HitReactPatrickAxe', 'GrabHitStunInuit']) {
      expect(poseOf({ animation, vx: 100, vy: 0 })?.tilt).toBeUndefined()
    }
  })

  test('is only for a launch animation on the ground, where a player bounces', () => {
    expect(poseOf({ animation: 'FirstPickUp', inAir: false, vx: 100, vy: 0 })?.tilt).toBeUndefined()
    expect(poseOf({ inAir: false, vx: 100, vy: 0 })?.tilt).toBeDefined()
  })
})

const hitAt = (step: number, strength: number, angle: number): ReplayLaunch => ({
  step,
  attacker: 2,
  victim: 1,
  move: 'SwordNeutral',
  strength,
  angle,
  stunMs: 320,
  di: '',
  angleBeforeDi: null,
})

type Combo = { launches?: ReplayLaunch[]; vx: number[]; vy?: number[]; hitstun?: Array<[number, boolean]> }

// a player facing left, hit to the right
const comboOf = ({ launches, vx, vy, hitstun = [[0, true]] }: Combo): Timeline => {
  const timeline = launched({ facingRight: false, vx: 0, vy: 0 })
  const still = vx.map(() => 0)
  const state = { ...timeline.state['1'], hitstun }

  return {
    ...timeline,
    launches,
    motion: { '1': { from: 0, x: still, y: still, velocityX: vx, velocityY: vy ?? still } },
    state: { '1': state },
  }
}

describe('the tilt of a player hit again', () => {
  test('stays as it was in the step of the hit, which stops them', () => {
    const timeline = comboOf({ launches: [hitAt(0, 90, 0), hitAt(2, 90, 90)], vx: [0, 88, 0, 0] })

    expect(poseAt(timeline, '1', 2)?.tilt).toEqual({ angle: 0, x: -25, y: -80 })
  })

  test('follows the hit of the step before when every step has one', () => {
    const timeline = comboOf({ launches: [hitAt(0, 90, 0), hitAt(1, 90, 90), hitAt(2, 90, 0)], vx: [0, 0, 0] })

    expect(poseAt(timeline, '1', 1)?.tilt?.angle).toBeCloseTo(0)
    expect(poseAt(timeline, '1', 2)?.tilt?.angle).toBeCloseTo(-Math.PI / 2)
    expect(poseAt(timeline, '1', 2)?.tilt?.y).toBeCloseTo(-55)
  })

  test('goes by their own hits, not by those of others', () => {
    const other = { ...hitAt(1, 90, 90), victim: 2 }
    const timeline = comboOf({ launches: [hitAt(0, 90, 0), other, hitAt(2, 90, 90)], vx: [0, 88, 0] })

    expect(poseAt(timeline, '1', 2)?.tilt?.angle).toBeCloseTo(0)
  })

  test('is none at any angle for hits of 50, the speed at which it ends', () => {
    // the length of (50 cos 19, 50 sin 19) comes out a hair above 50
    const angles = [0, 19, 46, 60, 109, 200]
    const launches = angles.map((angle, step) => hitAt(step, 50, angle))
    const timeline = comboOf({ launches, vx: angles.map(() => 0) })
    const tilts = angles.map((_, step) => poseAt(timeline, '1', step)?.tilt)

    expect(tilts.filter((tilt) => tilt !== undefined)).toEqual([])
  })

  test('is none in the flight after a hit of 50 either', () => {
    // recorded to two decimals, the speed comes out a hair above 50 here too
    const timeline = comboOf({ launches: [hitAt(0, 50, 161)], vx: [0, -47.28], vy: [0, -16.28] })

    expect(poseAt(timeline, '1', 1)?.tilt).toBeUndefined()
  })

  test('is none when a step of the flight has no speed recorded', () => {
    const timeline = comboOf({ launches: [hitAt(0, 90, 0)], vx: [0, 88, 86] })
    const motion = { '1': { from: 2, x: [0], y: [0], velocityX: [86], velocityY: [0] } }

    expect(poseAt({ ...timeline, motion }, '1', 2)?.tilt).toBeUndefined()
  })

  test('turns with their flight', () => {
    const timeline = comboOf({ launches: [hitAt(0, 90, 0)], vx: [0, 88, 60], vy: [0, 0, 60] })

    expect(poseAt(timeline, '1', 2)?.tilt?.angle).toBeCloseTo(Math.PI / 4)
  })

  test('goes by the speed at the step alone without launches', () => {
    const timeline = comboOf({ vx: [0, 30, 88] })

    expect(poseAt(timeline, '1', 1)?.tilt).toBeUndefined()
    expect(poseAt(timeline, '1', 2)?.tilt).toBeDefined()
  })

  test('starts a step after the hit that sends them flying', () => {
    const hitstun: Array<[number, boolean]> = [[1, true]]
    const timeline = comboOf({ launches: [hitAt(1, 90, 0)], vx: [80, 0, 88], hitstun })

    expect(poseAt(timeline, '1', 1)?.tilt).toBeUndefined()
    expect(poseAt(timeline, '1', 2)?.tilt).toBeDefined()
  })

  test('does not come back once they slowed down, until the next hit', () => {
    const timeline = comboOf({ launches: [hitAt(0, 60, 0), hitAt(4, 60, 0)], vx: [0, 58, 50, 55, 0, 58] })

    expect([1, 2, 3, 4, 5].map((step) => poseAt(timeline, '1', step)?.tilt !== undefined)).toEqual([
      true,
      false,
      false,
      false,
      true,
    ])
  })
})

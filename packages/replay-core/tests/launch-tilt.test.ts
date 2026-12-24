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

  test('is none on the ground, whatever the animation', () => {
    for (const animation of ['HitReactLaunch', 'FirstPickUp']) {
      expect(poseOf({ animation, inAir: false, vx: 100, vy: 0 })?.tilt).toBeUndefined()
    }
  })

  test("is none for a timeline that doesn't say who is in the air", () => {
    const timeline = launched({ vx: 100, vy: 0 })
    const state = { '1': { ...timeline.state['1'], inAir: undefined } }

    expect(poseAt({ ...timeline, state }, '1', 0)?.tilt).toBeUndefined()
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

type Runs = Array<[number, boolean]>
type Combo = { launches?: ReplayLaunch[]; x?: number[]; vx: number[]; vy?: number[]; hitstun?: Runs; inAir?: Runs }

// a player facing left, hit to the right
const comboOf = ({ launches, x, vx, vy, hitstun = [[0, true]], inAir = [[0, true]] }: Combo): Timeline => {
  const timeline = launched({ facingRight: false, vx: 0, vy: 0 })
  const still = vx.map(() => 0)
  const state = { ...timeline.state['1'], hitstun, inAir }

  return {
    ...timeline,
    launches,
    motion: { '1': { from: 0, x: x ?? still, y: still, velocityX: vx, velocityY: vy ?? still } },
    state: { '1': state },
  }
}

describe('the tilt of a player hit again', () => {
  test('goes on along their flight in the step of the hit, which stops them', () => {
    const timeline = comboOf({
      launches: [hitAt(0, 90, 0), hitAt(3, 90, 90)],
      vx: [0, 88, 86, 0],
      vy: [0, -44, -43, 0],
    })

    expect(poseAt(timeline, '1', 3)?.tilt).toEqual(poseOf({ facingRight: false, vx: 84, vy: -42 })?.tilt)
  })

  test('follows the hit of the step before when every step has one, a step of falling on', () => {
    const timeline = comboOf({ launches: [hitAt(0, 90, 0), hitAt(1, 90, 90), hitAt(2, 90, 0)], vx: [0, 0, 0] })

    expect(poseAt(timeline, '1', 1)?.tilt?.angle).toBeCloseTo(Math.atan2(1.44, 90))
    expect(poseAt(timeline, '1', 2)?.tilt?.angle).toBeCloseTo(-Math.PI / 2)
  })

  const angleAt = (timeline: Timeline, step: number) => poseAt(timeline, '1', step)?.tilt?.angle

  // hit at this speed both to the right and down, and what's left of it off a wall
  const DIAGONAL = 90 * Math.SQRT1_2
  const intoWall = Math.atan2(DIAGONAL + 1.44, DIAGONAL)
  const offWall = Math.atan2(DIAGONAL + 1.44, -0.8 * DIAGONAL)

  // a player held against a wall on their right by a hit at every step, and thrown off it after the last
  const held = { launches: [0, 1, 2].map((step) => hitAt(step, 90, -45)), vx: [0, 0, 0, -50] }

  test('is the bounce off the wall that hits in a row hold them against', () => {
    const timeline = comboOf(held)

    expect(angleAt(timeline, 1)).toBeCloseTo(offWall)
    expect(angleAt(timeline, 2)).toBeCloseTo(offWall)
  })

  test('is that bounce when a step has two hits, or a hit on someone else', () => {
    const twice = comboOf({ ...held, launches: [0, 1, 1, 2].map((step) => hitAt(step, 90, -45)) })
    const other = comboOf({ ...held, launches: [...held.launches, { ...hitAt(3, 90, 0), victim: 2 }] })

    for (const timeline of [twice, other]) {
      expect(angleAt(timeline, 1)).toBeCloseTo(offWall)
    }
  })

  test('is no bounce when the hits send them away from the wall, or on until they reach it', () => {
    const away = comboOf({ ...held, vx: [0, 0, 0, 50] })
    const reaching = comboOf({ ...held, x: [0, 20, 40, 60] })

    for (const timeline of [away, reaching]) {
      expect(angleAt(timeline, 1)).toBeCloseTo(intoWall)
    }
  })

  test('is that bounce for a player who drifts by less than a unit, but not for one who moves more', () => {
    const drifting = comboOf({ ...held, x: [0, 0.4, 0.8, 1.2] })
    const moving = comboOf({ ...held, x: [0, 2, 4, 6] })

    expect(angleAt(drifting, 1)).toBeCloseTo(offWall)
    expect(angleAt(moving, 1)).toBeCloseTo(intoWall)
  })

  test('is no bounce for a hit that hardly goes sideways', () => {
    const timeline = comboOf({ ...held, launches: [hitAt(0, 90, -88), hitAt(1, 90, -84), hitAt(2, 90, -45)] })

    expect(Math.cos(angleAt(timeline, 1) ?? 0)).toBeGreaterThan(0)
    expect(Math.cos(angleAt(timeline, 2) ?? 0)).toBeLessThan(0)
  })

  test('is no bounce for the one hit in a row away from the wall', () => {
    const launches = [hitAt(0, 90, -135), hitAt(1, 90, -45), hitAt(2, 90, -45)]
    const timeline = comboOf({ ...held, launches })

    expect(angleAt(timeline, 1)).toBeCloseTo(Math.atan2(DIAGONAL + 1.44, -DIAGONAL))
    expect(angleAt(timeline, 2)).toBeCloseTo(offWall)
  })

  test('is no bounce for hits in a row before the one that a wall ends', () => {
    const launches = [0, 1, 3].map((step) => hitAt(step, 90, -45))
    const timeline = comboOf({ launches, vx: [0, 0, 62, 0, -50] })

    expect(angleAt(timeline, 1)).toBeCloseTo(intoWall)
  })

  test('goes by their own hits, not by those of others', () => {
    const other = { ...hitAt(1, 90, 90), victim: 2 }
    const alone = comboOf({ launches: [hitAt(0, 90, 0), hitAt(2, 90, 90)], vx: [0, 88, 0] })
    const timeline = { ...alone, launches: [hitAt(0, 90, 0), other, hitAt(2, 90, 90)] }

    expect(poseAt(timeline, '1', 2)?.tilt).toBeDefined()
    expect(poseAt(timeline, '1', 2)?.tilt).toEqual(poseAt(alone, '1', 2)?.tilt)
  })

  // hits of real matches with one more in the step after, and whether the game turned the player in it
  test.each([
    { strength: 51, angle: 84.6, isTilted: false },
    { strength: 48, angle: 88.6, isTilted: false },
    { strength: 49.5, angle: 138.3, isTilted: false },
    { strength: 50, angle: -179.4, isTilted: true },
    { strength: 51.1, angle: 44.3, isTilted: true },
  ])('of $strength at $angle degrees goes by the speed after a step of falling', ({ strength, angle, isTilted }) => {
    const timeline = comboOf({ launches: [hitAt(0, strength, angle), hitAt(1, 90, 0)], vx: [0, 0] })

    expect(poseAt(timeline, '1', 1)?.tilt !== undefined).toBe(isTilted)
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
    const hitstun: Runs = [[1, true]]
    const timeline = comboOf({ launches: [hitAt(1, 90, 0)], vx: [80, 0, 88], hitstun })

    expect(poseAt(timeline, '1', 1)?.tilt).toBeUndefined()
    expect(poseAt(timeline, '1', 2)?.tilt).toBeDefined()
  })

  test('is back after a bounce, without another hit', () => {
    const inAir: Runs = [
      [0, true],
      [2, false],
      [3, true],
    ]

    const timeline = comboOf({ launches: [hitAt(0, 90, 0)], vx: [0, 88, 86, 84], inAir })

    expect([1, 2, 3].map((step) => poseAt(timeline, '1', step)?.tilt !== undefined)).toEqual([true, false, true])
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

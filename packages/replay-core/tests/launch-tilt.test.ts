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
type Combo = { launches?: ReplayLaunch[]; vx: number[]; vy?: number[]; hitstun?: Runs; inAir?: Runs; onWall?: Runs }

// a player facing left, hit to the right
const comboOf = ({ launches, vx, vy, hitstun = [[0, true]], inAir = [[0, true]], onWall }: Combo): Timeline => {
  const timeline = launched({ facingRight: false, vx: 0, vy: 0 })
  const still = vx.map(() => 0)
  const state = { ...timeline.state['1'], hitstun, inAir, onWall }

  return {
    ...timeline,
    launches,
    motion: { '1': { from: 0, x: still, y: still, velocityX: vx, velocityY: vy ?? still } },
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

  // a player hit into a wall on their right at every step, and thrown off it to the left after the last
  const heldToWall = {
    launches: [hitAt(0, 90, 0), hitAt(1, 90, 0), hitAt(2, 90, 0)],
    vx: [0, 0, 0, -72],
    onWall: [
      [0, true],
      [1, false],
    ] satisfies Runs,
  }

  test('is the bounce off the wall that hits in a row hold them to', () => {
    const angles = [1, 2, 3].map((step) => poseAt(comboOf(heldToWall), '1', step)?.tilt?.angle)

    expect(angles[0]).toBeCloseTo(Math.atan2(1.44, -72))
    expect(angles[1]).toBeCloseTo(Math.atan2(1.44, -72))
    expect(angles[2]).toBeCloseTo(Math.PI)
  })

  test('is no bounce for hits in a row away from the wall, or that only reach one at the end', () => {
    const away = comboOf({ ...heldToWall, vx: [0, 0, 0, 88] })
    const reachesWall = comboOf({ ...heldToWall, onWall: [[0, false]] })

    for (const timeline of [away, reachesWall]) {
      expect(poseAt(timeline, '1', 1)?.tilt?.angle).toBeCloseTo(Math.atan2(1.44, 90))
    }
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

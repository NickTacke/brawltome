import { describe, expect, test } from 'bun:test'
import type { StageSegment, Timeline } from '../src/index.ts'
import { shadowsAt } from '../src/index.ts'
import { ITEM_HEIGHTS } from '../src/item-heights.ts'

const line = (fromX: number, fromY: number, toX: number, toY: number, kind = 'HardCollision'): StageSegment => ({
  fromX,
  fromY,
  toX,
  toY,
  isSoft: kind.includes('Soft'),
  kind,
})

type Player = { x: number; y: number; facingRight?: boolean; weapon?: string; status?: string }

function timelineOf(platforms: StageSegment[], player: Player, objects: Timeline['objects'] = []): Timeline {
  const { x, y, facingRight = true, weapon = 'Hammer', status = 'live' } = player

  return {
    startStep: 0,
    endStep: 100,
    animations: [],
    stage: { cameraBounds: { x: 0, y: 0, width: 1, height: 1 }, platforms },
    positions: { every: 4, '1': { from: 0, x: [x], y: [y] } },
    state: {
      '1': { animation: [], facingRight: [[0, facingRight]], weapon: [[0, weapon]], status: [[0, status]] },
    },
    objects,
  }
}

const floor = line(1000, 500, 0, 500)

describe("a player's shadow", () => {
  test("lies on the ground under them, as wide as their weapon's stance", () => {
    expect(shadowsAt(timelineOf([floor], { x: 400, y: 500 }), 0)).toEqual([
      { fromX: 365.5, fromY: 500, toX: 461.25, toY: 500, height: 18, lift: 2, alpha: 0.5 },
    ])
  })

  test('turns with them', () => {
    const [shadow] = shadowsAt(timelineOf([floor], { x: 400, y: 500, facingRight: false }), 0)

    expect([shadow?.fromX, shadow?.toX]).toEqual([338.75, 434.5])
  })

  test('shrinks and pales with the height, and is gone at 350', () => {
    const [halfway] = shadowsAt(timelineOf([floor], { x: 400, y: 325 }), 0)

    expect(halfway).toEqual({ fromX: 382.75, fromY: 500, toX: 430.625, toY: 500, height: 9, lift: 2, alpha: 0.25 })
    expect(shadowsAt(timelineOf([floor], { x: 400, y: 150 }), 0)).toEqual([])
  })

  test('falls on the first platform below them, never on one above or on a line they fall through', () => {
    const platforms = [
      floor,
      line(0, 450, 1000, 450, 'SoftCollision'),
      line(0, 420, 1000, 420, 'TriggerCollision'),
      line(0, 300, 1000, 300, 'SoftCollision'),
    ]

    expect(shadowsAt(timelineOf(platforms, { x: 400, y: 400 }), 0)[0]?.fromY).toBe(450)
  })

  test('moves with a platform that moves, and goes with one that does', () => {
    const lift: StageSegment = {
      ...line(0, 400, 1000, 400),
      toStep: 60,
      moves: [
        [0, 0, 400, 1000, 400],
        [40, 0, 440, 1000, 440],
      ],
    }

    const timeline = timelineOf([floor, lift], { x: 400, y: 300 })

    expect([0, 20, 40, 80].map((step) => shadowsAt(timeline, step)[0]?.fromY)).toEqual([400, 420, 440, 500])
  })

  test('stops at the edge of the ground', () => {
    const [shadow] = shadowsAt(timelineOf([floor], { x: 980, y: 500 }), 0)

    expect([shadow?.fromX, shadow?.toX]).toEqual([945.5, 1000])
    expect(shadowsAt(timelineOf([floor], { x: 1001, y: 500 }), 0)).toEqual([])
  })

  test('runs on over ground that joins it', () => {
    const slope = line(1000, 500, 1100, 600)
    const [shadow] = shadowsAt(timelineOf([floor, slope], { x: 980, y: 500 }), 0)

    expect([shadow?.toX, shadow?.toY]).toEqual([1041.25, 541.25])
  })

  test('runs on to the left too, over a step of a few units but not over a drop', () => {
    const near = shadowsAt(timelineOf([floor, line(0, 501, -500, 501)], { x: 20, y: 500 }), 0)
    const deep = shadowsAt(timelineOf([floor, line(0, 503, -500, 503)], { x: 20, y: 500 }), 0)

    expect([near[0]?.fromX, near[0]?.fromY]).toEqual([-14.5, 501])
    expect([deep[0]?.fromX, deep[0]?.fromY]).toEqual([0, 500])
  })

  test('never lies on a wall, upright or nearly so', () => {
    const upright = line(1000, 500, 1000, 2100)
    const steep = line(1000, 500, 1080, 2100)
    const [shadow] = shadowsAt(timelineOf([floor, upright, steep], { x: 980, y: 500 }), 0)

    expect([shadow?.toX, shadow?.toY]).toEqual([1000, 500])
    expect(shadowsAt(timelineOf([upright], { x: 1000, y: 500 }), 0)).toEqual([])
  })

  test('stays when feet between two steps cut under the corner of a slope', () => {
    const slope = line(900, 600, 1000, 500)
    const [shadow] = shadowsAt(timelineOf([slope, line(1000, 500, 2000, 500)], { x: 1007.5, y: 501.5 }), 0)

    expect([shadow?.fromY, shadow?.alpha]).toEqual([527, 0.5])
  })

  test('is missing while they are out of play, and on a match without its stage', () => {
    expect(shadowsAt(timelineOf([floor], { x: 400, y: 500, status: 'respawning' }), 0)).toEqual([])
    expect(shadowsAt({ ...timelineOf([], { x: 400, y: 500 }), stage: undefined }, 0)).toEqual([])
  })
})

const objectAt = (name: string, x: number): NonNullable<Timeline['objects']>[number] => ({
  from: 0,
  to: 100,
  owner: null,
  file: 'Gfx.swf',
  class: name,
  animation: [[0, 0, 0, 0]],
  transform: [[0, 1, 0, 0, 1, x, 499]],
})

test('a thrown weapon casts one too, one waiting to be picked up or an effect none', () => {
  const objects = [
    objectAt('a__AnimationWeaponAxe', 200),
    objectAt('a__AnimationWeaponCrate', 500),
    objectAt('a_DashForward', 600),
  ]

  const shadows = shadowsAt(timelineOf([floor], { x: 400, y: 0 }, objects), 0)

  expect(shadows).toHaveLength(1)
  expect(shadows[0]?.fromX).toBeCloseTo(200 - 80 * (1 - 1 / 350))
})

test('a gadget casts one wherever it lies, each item as wide as it is and higher up than under a player', () => {
  const widths: Array<[string, number]> = [
    ['a__AnimationBouncyBomb', 70],
    ['a_SfxAnimationProxMine', 90],
    ['a__AnimationWeaponSword', 130],
    ['a__AnimationWeaponRocketLance', 270],
  ]

  const objects = widths.map(([name]) => objectAt(name, 500))
  const shadows = shadowsAt(timelineOf([floor], { x: 400, y: 0 }, objects), 0)

  expect(shadows.map(({ fromX, toX }) => toX - fromX)).toEqual(
    widths.map(([, width]) => expect.closeTo(width * (1 - 1 / 350))),
  )

  expect(shadows.map(({ lift }) => lift)).toEqual([9, 9, 9, 9])
})

test('every weapon and gadget the camera knows casts one, but the crate', () => {
  const names = Object.keys(ITEM_HEIGHTS)

  const casting = names.filter(
    (name) => shadowsAt(timelineOf([floor], { x: 400, y: 0 }, [objectAt(name, 500)]), 0).length,
  )

  expect(casting).toEqual(names.filter((name) => name !== 'a__AnimationWeaponCrate'))
})

test('the items of other game modes cast one too', () => {
  const objects = [objectAt('a__AnimationTreasure500', 300), objectAt('a__AnimationSnowball', 600)]
  const shadows = shadowsAt(timelineOf([floor], { x: 400, y: 0 }, objects), 0)

  expect(shadows.map(({ fromX, toX }) => toX - fromX)).toEqual([
    expect.closeTo(120 * (1 - 1 / 350)),
    expect.closeTo(70 * (1 - 1 / 350)),
  ])
})

test('a companion casts one as wide as it is', () => {
  const objects = [objectAt('a__CompanionAnimationNix1', 200), objectAt('a__CompanionAnimationDonkey1', 600)]
  const shadows = shadowsAt(timelineOf([floor], { x: 400, y: 0 }, objects), 0)
  const strength = 1 - 6 / 350

  expect(shadows.map(({ fromX, toX }) => toX - fromX)).toEqual([
    expect.closeTo(65.4 * strength),
    expect.closeTo(90 * (1 - 1 / 350)),
  ])

  expect(shadows.map(({ lift }) => lift)).toEqual([2, 2])
})

import { describe, expect, test } from 'bun:test'
import type { StageSegment, Timeline } from '../src/index.ts'
import { shadowsAt } from '../src/index.ts'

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
      { fromX: 365.5, fromY: 500, toX: 461.25, toY: 500, height: 18, alpha: 0.5 },
    ])
  })

  test('turns with them', () => {
    const [shadow] = shadowsAt(timelineOf([floor], { x: 400, y: 500, facingRight: false }), 0)

    expect([shadow?.fromX, shadow?.toX]).toEqual([338.75, 434.5])
  })

  test('shrinks and pales with the height, and is gone at 350', () => {
    const [halfway] = shadowsAt(timelineOf([floor], { x: 400, y: 325 }), 0)

    expect(halfway).toEqual({ fromX: 382.75, fromY: 500, toX: 430.625, toY: 500, height: 9, alpha: 0.25 })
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

  test('is missing while they are out of play, and on a match without its stage', () => {
    expect(shadowsAt(timelineOf([floor], { x: 400, y: 500, status: 'respawning' }), 0)).toEqual([])
    expect(shadowsAt({ ...timelineOf([], { x: 400, y: 500 }), stage: undefined }, 0)).toEqual([])
  })
})

test('a weapon or crate casts one too, an effect none', () => {
  const objectAt = (name: string, x: number): NonNullable<Timeline['objects']>[number] => ({
    from: 0,
    to: 100,
    owner: null,
    file: 'Gfx.swf',
    class: name,
    animation: [[0, 0, 0, 0]],
    transform: [[0, 1, 0, 0, 1, x, 499]],
  })

  const objects = [objectAt('a__AnimationWeaponCrate', 200), objectAt('a_DashForward', 600)]
  const shadows = shadowsAt(timelineOf([floor], { x: 400, y: 0 }, objects), 0)

  expect(shadows).toHaveLength(1)
  expect(shadows[0]?.fromX).toBeCloseTo(200 - 80 * (1 - 10 / 350))
})

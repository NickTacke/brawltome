// the shadow the game draws on the ground under a player, a companion or an item. no Node APIs. the rules are class
// `_-T1` in 11.00 and the bounds Entity, the companions and the items give it, as `bhnative dump --code` prints them;
// compared with the game's own replays frame by frame
import { positionAt } from './motion.ts'
import type { StageSegment } from './stage.ts'
import { segmentAt } from './stage.ts'
import { valueAt } from './steps.ts'
import type { ObjectPose, Timeline } from './timeline.ts'
import { objectsAt } from './timeline.ts'

const SHADOW = {
  // a shadow shrinks and pales with the height over the ground, and is gone at this many level units
  reach: 350,
  // on the ground
  height: 18,
  alpha: 0.5,
  // an item casts from its middle: this far to each side, from this far above its place
  itemSide: 80,
  itemLift: 9,
  // a shadow runs on over the ground one unit past an edge, if that lies no more than this much below the line it left
  drop: 2,
  // feet eased between two steps can cut this far under the corner of a slope
  cornerCut: 8,
}

// how far a shadow goes to the left and right of a player facing right, by the weapon held
const SIDES = new Map<string, [number, number]>([
  ['Pistol', [37.9, 42.75]],
  ['Sword', [53.1, 48.2]],
  ['RocketLance', [30.05, 34.05]],
  ['Hammer', [34.5, 61.25]],
  ['Spear', [49.7, 54.6]],
  ['Katar', [49.15, 48.8]],
  ['Bow', [66.3, 36.5]],
  ['Axe', [57.15, 51.35]],
  ['Fists', [39.7, 51.35]],
  ['Scythe', [55.35, 47.85]],
  ['Cannon', [39.9, 61.05]],
  ['Orb', [55.5, 45.85]],
  ['Greatsword', [39.4, 67.55]],
  ['Boots', [39.7, 51.35]],
  ['Chakram', [39.7, 51.35]],
])

const DEFAULT_SIDES: [number, number] = [39.1, 60.6]

// half the width of each companion, by its animation class, and where it casts from, y down from its place
const COMPANIONS = new Map<string, { side: number; y: number }>([
  ['a__CompanionAnimation', { side: 53.4, y: -5 }],
  ['a__CompanionAnimationGhost1', { side: 32.7, y: -130 }],
  ['a__CompanionAnimationNix1', { side: 32.7, y: -5 }],
  ['a__CompanionAnimationButterscotch', { side: 32.7, y: -5 }],
  ['a__CompanionAnimationDomoJr', { side: 32.7, y: -5 }],
  ['a__CompanionAnimationMurphy1', { side: 32.7, y: -5 }],
  ['a__CompanionAnimationTanuki1', { side: 27.5, y: 0 }],
  ['a__CompanionAnimationDonkey1', { side: 45, y: 0 }],
])

// players and items fall through these
const OPEN_KINDS = new Set(['TriggerCollision', 'MudCollision'])

// a flat ellipse from its left end to its right one, along the ground, in level units. it is thinner and paler the
// higher its player or item is
export type Shadow = { fromX: number; fromY: number; toX: number; toY: number; height: number; alpha: number }

// a line of the ground, from left to right
type Ground = { left: number; leftY: number; right: number; rightY: number }

type Caster = { x: number; y: number; left: number; right: number }

function groundOf(segment: StageSegment, step: number): Ground[] {
  const line = OPEN_KINDS.has(segment.kind ?? '') ? undefined : segmentAt(segment, step)

  // a wall holds no shadow
  if (!line || line.fromX === line.toX) {
    return []
  }

  const { fromX, fromY, toX, toY } = line

  return fromX < toX
    ? [{ left: fromX, leftY: fromY, right: toX, rightY: toY }]
    : [{ left: toX, leftY: toY, right: fromX, rightY: fromY }]
}

const spans = (ground: Ground, x: number) => x >= ground.left && x <= ground.right

const heightAt = ({ left, leftY, right, rightY }: Ground, x: number) =>
  leftY + ((rightY - leftY) * (x - left)) / (right - left)

function firstBelow(grounds: Ground[], x: number, y: number, reach: number): Ground | undefined {
  let nearest: Ground | undefined
  let nearestY = y + reach

  for (const ground of grounds) {
    const groundY = spans(ground, x) ? heightAt(ground, x) : Infinity

    if (groundY >= y && groundY < nearestY) {
      nearest = ground
      nearestY = groundY
    }
  }

  return nearest
}

// the ground past an edge, looked for from just over the line it is the edge of. a wall or a steep drop isn't found
function groundPast(grounds: Ground[], { leftY, rightY }: Ground, x: number): Ground | undefined {
  const top = Math.min(leftY, rightY) - 1

  return firstBelow(grounds, x, top, Math.max(leftY, rightY) + SHADOW.drop - top)
}

// where a shadow that reaches for x ends: there, or at the edge of the last ground that goes on towards it
function endTowards(grounds: Ground[], start: Ground, x: number): { x: number; y: number } {
  const isLeft = x < start.left
  let ground = start

  // each round moves on to ground further out, so it ends at the latest with the last
  while (!spans(ground, x)) {
    const edgeX = isLeft ? ground.left : ground.right
    const next = groundPast(grounds, ground, isLeft ? edgeX - 1 : edgeX + 1)

    if (!next) {
      return { x: edgeX, y: heightAt(ground, edgeX) }
    }

    ground = next
  }

  return { x, y: heightAt(ground, x) }
}

function shadowOf(caster: Caster, grounds: Ground[]): Shadow[] {
  const ground = firstBelow(grounds, caster.x, caster.y - SHADOW.cornerCut, SHADOW.reach + SHADOW.cornerCut)

  if (!ground) {
    return []
  }

  const height = Math.max(0, heightAt(ground, caster.x) - caster.y)
  const strength = 1 - height / SHADOW.reach
  const from = endTowards(grounds, ground, caster.x - caster.left * strength)
  const to = endTowards(grounds, ground, caster.x + caster.right * strength)

  return [
    {
      fromX: from.x,
      fromY: from.y,
      toX: to.x,
      toY: to.y,
      height: SHADOW.height * strength,
      alpha: SHADOW.alpha * strength,
    },
  ]
}

function playerCaster(timeline: Timeline, slot: string, step: number): Caster[] {
  const state = timeline.state[slot]
  const status = valueAt(state?.status, step) ?? 'live'
  const position = positionAt(timeline, slot, step)

  if (!position || (status !== 'live' && status !== 'held')) {
    return []
  }

  const [behind, ahead] = SIDES.get(valueAt(state?.weapon, step) ?? '') ?? DEFAULT_SIDES
  const isFacingRight = valueAt(state?.facingRight, step) ?? true

  return [{ ...position, left: isFacingRight ? behind : ahead, right: isFacingRight ? ahead : behind }]
}

// a weapon that was thrown or knocked away, or a companion. one that waits in its light to be picked up casts none
function objectCaster(timeline: Timeline, pose: ObjectPose): Caster[] {
  const name = timeline.objects?.[pose.index]?.class ?? ''
  const isItem = name.startsWith('a__AnimationWeapon') && name !== 'a__AnimationWeaponCrate'
  const [, , , , x, y] = pose.matrix

  if (isItem) {
    return [{ x, y: y - SHADOW.itemLift, left: SHADOW.itemSide, right: SHADOW.itemSide }]
  }

  const companion = COMPANIONS.get(name)

  return companion ? [{ x, y: y + companion.y, left: companion.side, right: companion.side }] : []
}

// shadowsAt lists the shadows on the ground at a step; none for a timeline without its stage
export function shadowsAt(timeline: Timeline, step: number): Shadow[] {
  const grounds = (timeline.stage?.platforms ?? []).flatMap((segment) => groundOf(segment, step))

  if (grounds.length === 0) {
    return []
  }

  const casters = [
    ...Object.keys(timeline.state).flatMap((slot) => playerCaster(timeline, slot, step)),
    ...objectsAt(timeline, step).flatMap((pose) => objectCaster(timeline, pose)),
  ]

  return casters.flatMap((caster) => shadowOf(caster, grounds))
}

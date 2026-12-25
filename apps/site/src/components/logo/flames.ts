import type { Point } from './flame-edges'
import { fireEdge } from './flame-edges'
import type { Beat } from './rhythm'
import { ease, strengthAt } from './rhythm'

type Flame = Beat & {
  baseY: number
  topY: number
  reach: number
  // how long it takes to follow the book
  lagSec: number
  root: Point
  // how far its end turns over, clockwise is positive
  bend: number
  // where on the edge the flame ends, and how many points before and after it bend along
  tip: number
  spanBefore: number
  spanAfter: number
}

const left: Flame = {
  baseY: 330,
  topY: 164,
  reach: 27,
  turnSec: 1.7,
  seed: 3,
  side: 0,
  lagSec: 0.3,
  root: [150, 262],
  // outwards, because inwards closes the scoop beside it and the fire becomes one round shape
  bend: -0.19,
  tip: 69,
  spanBefore: 30,
  spanAfter: 30,
}

const crown: Flame = {
  baseY: 185,
  topY: 51,
  reach: 25,
  turnSec: 1.55,
  seed: 6,
  side: 0.6,
  lagSec: 0.4,
  root: [262, 150],
  bend: 0.37,
  tip: 160,
  // only the hook on its right bends, its left tip stays up
  spanBefore: 21,
  spanAfter: 34,
}

const right: Flame = {
  baseY: 330,
  topY: 104,
  reach: 21,
  turnSec: 1.8,
  seed: 9,
  side: 1,
  lagSec: 0.35,
  root: [372, 235],
  bend: -0.13,
  tip: 219,
  spanBefore: 32,
  spanAfter: 32,
}

const lowRight: Flame = {
  baseY: 345,
  topY: 268,
  reach: 13,
  turnSec: 1.6,
  seed: 14,
  side: 1,
  lagSec: 0.25,
  root: [380, 318],
  bend: 0.26,
  tip: 283,
  spanBefore: 22,
  spanAfter: 22,
}

// a flame's part in one point of the edge
export type Part = {
  flame: Flame
  // a point in the scoop between two flames belongs to both, so the scoop stays round
  share: number
  // 0 at the flame's base and 1 at its top
  height: number
  // 1 where the flame ends and next to 0 away from there
  tipness: number
}

const halfScoop = 9
// the edge points in the middle of the scoops: after the left flame, the crown and the right flame
const [leftScoop, crownScoop, rightScoop] = [80, 204, 277]

// 0 before a scoop and 1 past it
function passed(index: number, scoop: number): number {
  return ease((index - scoop + halfScoop) / (2 * halfScoop))
}

function partsOf(index: number, y: number): Part[] {
  const pastLeft = passed(index, leftScoop)
  const pastCrown = passed(index, crownScoop)
  const pastRight = passed(index, rightScoop)

  const shares: Array<[Flame, number]> = [
    [left, 1 - pastLeft],
    [crown, pastLeft * (1 - pastCrown)],
    [right, pastCrown * (1 - pastRight)],
    [lowRight, pastRight],
  ]

  return shares
    .filter(([, share]) => share > 0)
    .map(([flame, share]) => {
      const span = index < flame.tip ? flame.spanBefore : flame.spanAfter

      return {
        flame,
        share,
        height: Math.min(1.1, Math.max(0, (flame.baseY - y) / (flame.baseY - flame.topY))),
        tipness: Math.exp(-(((index - flame.tip) / span) ** 2)),
      }
    })
}

export const edgeParts: Part[][] = fireEdge.map(([, y], index) => partsOf(index, y))

function pullOf(flame: Flame, timeSec: number, y: number): number {
  const strength = strengthAt(timeSec, y, flame)

  // the right flame sits under the crown's hook, so it only goes all the way up together with the crown
  return flame === right ? strength * (0.45 + 0.55 * Math.min(1, strengthAt(timeSec, 60, crown))) : strength
}

export function turnAround([x, y]: Point, [rootX, rootY]: Point, angle: number): Point {
  const [dx, dy] = [x - rootX, y - rootY]

  return [rootX + dx * Math.cos(angle) - dy * Math.sin(angle), rootY + dx * Math.sin(angle) + dy * Math.cos(angle)]
}

// each flame gets longer as the swell passes, and then its end bends over and lets go again
export function burn(point: Point, parts: Part[], timeSec: number, amount: number): Point {
  const [x, y] = point
  let [movedX, movedY] = [x, y]

  for (const { flame, share, height, tipness } of parts) {
    // the bend comes after the stretch, and the very end comes last
    const bent = Math.max(0, pullOf(flame, timeSec - 0.28 - 0.16 * height, y) - 0.1)
    const angle = flame.bend * 0.5 * amount * bent * height ** 2 * tipness
    const [turnedX, turnedY] = turnAround(point, flame.root, angle)
    const stretch = amount * flame.reach * pullOf(flame, timeSec, y) * height ** 1.4

    movedX += share * (turnedX - x)
    movedY += share * (turnedY - y - stretch)
  }

  return [movedX, movedY]
}

// the small flame on top never leaves: it answers the crown a moment later
export function crownPull(timeSec: number): number {
  return pullOf(crown, timeSec, 52)
}

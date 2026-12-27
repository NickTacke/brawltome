import type { Point } from '../replay/point'

// a part of the page, as the browser measures it
export type Area = { left: number; right: number; top: number; bottom: number }

// a pointer that moved less than this between two looks has no heading yet
export const leastMovePx = 5

function isInside({ x, y }: Point, { left, right, top, bottom }: Area): boolean {
  return x >= left && x <= right && y >= top && y <= bottom
}

// where along one axis a line from a point enters and leaves a stretch, in steps of its move. null when it runs
// beside the stretch and never gets into it
function crossing(from: number, move: number, low: number, high: number): [number, number] | null {
  if (move === 0) {
    return from >= low && from <= high ? [-Infinity, Infinity] : null
  }

  const [one, other] = [(low - from) / move, (high - from) / move]

  return [Math.min(one, other), Math.max(one, other)]
}

// whether a pointer that went from one point to the next is on its way to an area: going on straight it would get
// there. one that hardly moved, or is in the area already, is on its way nowhere
export function isHeadedFor(from: Point, to: Point, area: Area): boolean {
  const move = { x: to.x - from.x, y: to.y - from.y }

  if (Math.hypot(move.x, move.y) < leastMovePx || isInside(to, area)) {
    return false
  }

  const across = crossing(to.x, move.x, area.left, area.right)
  const down = crossing(to.y, move.y, area.top, area.bottom)

  if (!across || !down) {
    return false
  }

  const [enters, leaves] = [Math.max(across[0], down[0]), Math.min(across[1], down[1])]

  return enters <= leaves && leaves > 0
}

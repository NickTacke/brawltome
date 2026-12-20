import type { Pose } from './pose'

// a tag with its three stock dots and a little air
export const tagHeightPx = 20
export const tagWidthPx = 68
// level units above the feet, just over a standing legend's head
export const tagLift = 190

type Frame = { width: number; height: number }
type PlacedTag = { x: number; y: number }

function isTaken(placed: PlacedTag[], x: number, y: number): boolean {
  return placed.some((tag) => Math.abs(tag.x - x) < tagWidthPx && Math.abs(tag.y - y) < tagHeightPx)
}

// always ends: each tag placed before takes at most two levels
function freeLift(placed: PlacedTag[], x: number, y: number): number {
  let lift = 0

  while (isTaken(placed, x, y - lift * tagHeightPx)) {
    lift += 1
  }

  return lift
}

// in tag heights; slot order keeps a tag on its level from frame to frame while the same players stand together
export function tagLifts(poses: Pose[], frame: Frame | null): Map<number, number> {
  const lifts = new Map<number, number>()

  if (!frame) {
    return lifts
  }

  const placed: PlacedTag[] = []

  for (const pose of [...poses].sort((left, right) => left.slot - right.slot)) {
    const x = pose.x * frame.width
    const y = pose.y * frame.height
    const lift = freeLift(placed, x, y)

    placed.push({ x, y: y - lift * tagHeightPx })
    lifts.set(pose.slot, lift)
  }

  return lifts
}

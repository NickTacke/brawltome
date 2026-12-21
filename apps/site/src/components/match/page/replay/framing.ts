import type { Rect } from '@brawltome/replay-core'
import type { Point } from './point'

// from the feet, a player's position, to about the middle of their body, in level units
const bodyMiddle = 110
// how much of the picture lies ahead of the hit, as a share of its size on each axis
const lookAhead = 0.24
// how far along the flight its direction is read
const headingAt = 700
// the trail runs on past the picture's edge, so its end isn't seen
const pastEdge = 120

function pointAlong(path: Point[], distance: number): Point | undefined {
  const from = path[0]

  return from
    ? (path.find((point) => Math.hypot(point.x - from.x, point.y - from.y) >= distance) ?? path.at(-1))
    : undefined
}

// a picture of the hit that took a stock, close enough to see who it was, with room on the side they fly to
export function flightView(path: Point[], width: number, aspectRatio: number): Rect {
  const height = width / aspectRatio
  const from = path[0] ?? { x: 0, y: 0 }
  const towards = pointAlong(path, headingAt) ?? from
  const length = Math.hypot(towards.x - from.x, towards.y - from.y) || 1

  const middle = {
    x: from.x + ((towards.x - from.x) / length) * lookAhead * width,
    y: from.y - bodyMiddle + ((towards.y - from.y) / length) * lookAhead * height,
  }

  return { x: middle.x - width / 2, y: middle.y - height / 2, width, height }
}

function isInside(point: Point, view: Rect): boolean {
  return (
    point.x >= view.x - pastEdge &&
    point.x <= view.x + view.width + pastEdge &&
    point.y >= view.y - pastEdge &&
    point.y <= view.y + view.height + pastEdge
  )
}

// the flight up to where it leaves the picture for the first time, with the point that is out
export function pathInView<Sample extends Point>(path: Sample[], view: Rect): Sample[] {
  const outAt = path.findIndex((point) => !isInside(point, view))

  return outAt < 0 ? path : path.slice(0, outAt + 1)
}

// a legend's feet are its position, so a view around two of them needs room above for their bodies
const bodyHeight = 260
const closeUpPadding = 230
// two players standing on each other still get a picture with some stage in it
const closeUpMinWidth = 1150

// a close picture of the players a hit is about, around the middle of them all
export function closeUpView(players: Point[], aspectRatio: number): Rect {
  const xs = players.map(({ x }) => x)
  const ys = players.map(({ y }) => y)
  const [left, right] = [Math.min(...xs) - closeUpPadding, Math.max(...xs) + closeUpPadding]
  const [top, bottom] = [Math.min(...ys) - bodyHeight - closeUpPadding, Math.max(...ys) + closeUpPadding]
  const width = Math.max(right - left, (bottom - top) * aspectRatio, closeUpMinWidth)
  const height = width / aspectRatio

  return { x: (left + right - width) / 2, y: (top + bottom - height) / 2, width, height }
}

// the entries a strobe picture keeps of a path: one each time the player has moved far enough to stand clear of
// the one before, and always the first
export function spacedIndexes(path: Point[], spacing: number, most: number): number[] {
  const kept: number[] = []

  for (const [index, point] of path.entries()) {
    const last = path[kept.at(-1) ?? -1]

    if (!last || Math.hypot(point.x - last.x, point.y - last.y) >= spacing) {
      kept.push(index)
    }
  }

  if (kept.length <= most) {
    return kept
  }

  // too many to read: every nth, keeping the first
  const every = Math.ceil(kept.length / most)

  return kept.filter((_, index) => index % every === 0)
}

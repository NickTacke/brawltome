import type { Rect } from '@brawltome/replay-core'
import type { Point } from './point'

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

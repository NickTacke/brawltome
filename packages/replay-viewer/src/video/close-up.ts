import type { Match } from '@brawltome/match-drawing'
import type { Rect } from '@brawltome/replay-core'
import { positionAt } from '@brawltome/replay-core'

// in level units. a position is where the feet are, so there has to be room above it for the body
const bodyHeight = 260
const padding = 230
// two players on top of each other are still seen with some stage round them
const leastWidth = 1150

// closeUpOf is a view round a few players, or none when they aren't on the stage
export function closeUpOf(match: Match, slots: number[], step: number, aspectRatio: number): Rect | undefined {
  const places = slots.flatMap((slot) => positionAt(match.timeline, slot, step) ?? [])

  if (places.length === 0) {
    return undefined
  }

  const xs = places.map(({ x }) => x)
  const ys = places.map(({ y }) => y)
  const left = Math.min(...xs) - padding
  const right = Math.max(...xs) + padding
  const top = Math.min(...ys) - bodyHeight - padding
  const bottom = Math.max(...ys) + padding
  const width = Math.max(right - left, (bottom - top) * aspectRatio, leastWidth)
  const height = width / aspectRatio

  return { x: (left + right - width) / 2, y: (top + bottom - height) / 2, width, height }
}

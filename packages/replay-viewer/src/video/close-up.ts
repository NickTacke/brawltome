import type { Match } from '@brawltome/match-drawing'
import type { Rect } from '@brawltome/replay-core'
import { positionAt } from '@brawltome/replay-core'

// in level units. a position is where the feet are, so there has to be room above it for the body
const bodyHeight = 260

// how much is seen round the players. two on top of each other still get the least width
export type Room = { padding: number; leastWidth: number }

const someStage: Room = { padding: 230, leastWidth: 1150 }

// for a picture so small that only the players themselves can be told apart
export const tightRoom: Room = { padding: 50, leastWidth: 620 }
// the sidekick flies over its player
export const sidekickRoom: Room = { padding: 170, leastWidth: 900 }
// for what reaches further than the players do
export const wideRoom: Room = { padding: 380, leastWidth: 1800 }

// closeUpOf is a view round a few players, or none when they aren't on the stage
export function closeUpOf(
  match: Match,
  slots: number[],
  step: number,
  aspectRatio: number,
  { padding, leastWidth }: Room = someStage,
): Rect | undefined {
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

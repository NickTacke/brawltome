import type { DodgeSide } from './dodge-parts'
import type { RingCount, RingFrame, RingLayout } from './ring-geometry'
import { fanExtent } from './ring-geometry'

// the room the words of a side take in a drawing, with the air round them, and how far down the panel's title
// stands over the drawing's top left
export type WordsRoom = { wide: number; tall: number; titleEnd: number }

export const wideWords: WordsRoom = { wide: 78, tall: 60, titleEnd: 56 }

// the words stop shrinking with the drawing where they could no longer be read, so in a small drawing they take
// more of it: below 410px wide they are 68px or more. the title has a line of its own there
export const narrowWords: WordsRoom = { wide: 106, tall: 76, titleEnd: 0 }

const air = 8

// where the words of a side stand, from the middle of the ring: beside its pieces, past their far end, or where
// those reach too far for that, at the far end of the room right over or under them
export type SidePlace =
  | { at: 'beside'; out: number }
  | { at: 'over'; out: number; up: number }
  | { at: 'under'; out: number; down: number }

// how far a side's words can go outward: away to the edge of the drawing, towards up to the enemies
function roomOf({ size, middle, towardsRoom }: RingFrame, side: DodgeSide): number {
  return side === 'away' ? middle.x : size.width - towardsRoom - air - middle.x
}

// the words are always next to the pieces they count. beside them they are next to all three, so that comes first.
// else they stand on the side of the shorter diagonal, which is nearer to the three, and never under the title
export function placeSide(
  frame: RingFrame,
  layout: RingLayout,
  counts: RingCount[],
  side: DodgeSide,
  words: WordsRoom = wideWords,
): SidePlace {
  const room = roomOf(frame, side)
  const from = room - words.wide
  const { reach, over, under } = fanExtent(layout, counts, side, from, room)

  if (reach + air <= from) {
    return { at: 'beside', out: reach + air }
  }

  const isUnderTitle = side === 'away' && frame.middle.y - over - air - words.tall < words.titleEnd

  if (under < over || isUnderTitle) {
    return { at: 'under', out: from, down: under + air }
  }

  return { at: 'over', out: from, up: over + air }
}

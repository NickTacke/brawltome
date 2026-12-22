// a mark on the page, and where along it the pointer came in
export type MarkBox = { left: number; top: number; right: number; bottom: number; atX: number }

type Size = { width: number; height: number }

export type MiniPlace = { left: number; top: number }

const gap = 10
const edge = 8

function within(value: number, low: number, high: number): number {
  return Math.min(Math.max(value, low), Math.max(high, low))
}

// beside the mark and never over it: above when that fits, else below, else on the side with more room
export function placeMini(mark: MarkBox, size: Size, screen: Size): MiniPlace {
  const left = within(mark.atX - size.width / 2, edge, screen.width - size.width - edge)
  const above = mark.top - gap - size.height
  const below = mark.bottom + gap

  if (above >= edge) {
    return { left, top: above }
  }

  if (below + size.height <= screen.height - edge) {
    return { left, top: below }
  }

  const middle = (mark.top + mark.bottom - size.height) / 2
  const top = within(middle, edge, screen.height - size.height - edge)
  const isRightWider = screen.width - mark.right >= mark.left

  const beside = isRightWider ? mark.right + gap : mark.left - gap - size.width

  return { left: within(beside, edge, screen.width - size.width - edge), top }
}

// lays rectangles out on shelves: side by side from the left, the tallest first, and on a new shelf below when one is
// full. no DOM

export type Size = { width: number; height: number }
export type Place = { left: number; top: number }

// shelvesOf gives each item its place, with gap free on every side of it, and the size they all fit in
export function shelvesOf<Item extends Size>(items: Item[], gap: number): Size & { placed: Array<Item & Place> } {
  const area = items.reduce((sum, { width, height }) => sum + (width + gap) * (height + gap), 0)
  const widest = items.reduce((most, item) => Math.max(most, item.width), 0)
  const width = Math.max(Math.ceil(Math.sqrt(area)), widest + gap) + gap
  const tallestFirst = [...items].sort((one, other) => other.height - one.height)
  const placed: Array<Item & Place> = []
  let left = gap
  let top = gap
  let bottom = gap

  for (const item of tallestFirst) {
    if (left + item.width + gap > width) {
      left = gap
      top = bottom
    }

    placed.push({ ...item, left, top })
    left += item.width + gap
    bottom = Math.max(bottom, top + item.height + gap)
  }

  return { width, height: bottom, placed }
}

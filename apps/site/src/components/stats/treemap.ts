export type Box = { left: number; top: number; width: number; height: number }

function worstRatio(areas: number[], side: number): number {
  const total = areas.reduce((sum, area) => sum + area, 0)

  return Math.max(
    ...areas.map((area) => Math.max((side * side * area) / total ** 2, total ** 2 / (side * side * area))),
  )
}

// squarified treemap, values largest first
export function squarify(values: number[], width: number, height: number): Box[] {
  const total = values.reduce((sum, value) => sum + value, 0)
  const areas = values.map((value) => (value / total) * width * height)
  const boxes: Box[] = []
  const free = { left: 0, top: 0, width, height }
  let start = 0

  while (start < areas.length) {
    const side = Math.min(free.width, free.height)
    let end = start + 1

    while (
      end < areas.length &&
      worstRatio(areas.slice(start, end + 1), side) <= worstRatio(areas.slice(start, end), side)
    ) {
      end += 1
    }

    const row = areas.slice(start, end)
    const depth = row.reduce((sum, area) => sum + area, 0) / side
    let offset = 0

    for (const area of row) {
      const length = area / depth

      boxes.push(
        free.width >= free.height
          ? { left: free.left, top: free.top + offset, width: depth, height: length }
          : { left: free.left + offset, top: free.top, width: length, height: depth },
      )

      offset += length
    }

    if (free.width >= free.height) {
      free.left += depth
      free.width -= depth
    } else {
      free.top += depth
      free.height -= depth
    }

    start = end
  }

  return boxes
}

// gainOf turns decibels into the factor an audio node takes
export const gainOf = (decibels: number) => 10 ** (decibels / 20)

// decibelsOf turns a sample's height into decibels, silence into -Infinity
export const decibelsOf = (height: number) => 20 * Math.log10(height)

// valueAt reads a list of [at, value] with straight lines between them, held at both ends. where it jumps, the later
// value counts
export function valueAt(points: Array<[number, number]>, at: number): number {
  const after = points.findIndex(([from]) => from > at)
  const before = after === -1 ? points.at(-1) : points[after - 1]
  const next = points[after]

  if (!before) {
    return next?.[1] ?? 1
  }

  if (!next) {
    return before[1]
  }

  return before[1] + ((next[1] - before[1]) * (at - before[0])) / (next[0] - before[0])
}

import type { Series } from './line'

// the timeline keeps each player's state as change lists: [step, value from then on], in step order

// the last change at or before the step
export function valueAt<Value>(series: Series<Value>, step: number, fallback: Value): Value {
  let low = 0
  let high = series.length - 1
  let found = -1

  while (low <= high) {
    const middle = (low + high) >> 1

    if ((series[middle]?.[0] ?? Number.POSITIVE_INFINITY) <= step) {
      found = middle
      low = middle + 1
    } else {
      high = middle - 1
    }
  }

  return found < 0 ? fallback : (series[found]?.[1] ?? fallback)
}

// the first entry is where the list starts, not a switch
export function stepsWhereBecame<Value>(series: Series<Value>, value: Value): number[] {
  return series.flatMap(([step, current], index) => (index > 0 && current === value ? [step] : []))
}

// from and to are inclusive
export function lastBecameWithin<Value>(series: Series<Value>, value: Value, from: number, to: number): number | null {
  let found: number | null = null

  for (const [step, current] of series) {
    if (step > to) {
      break
    }

    if (step >= from && current === value) {
      found = step
    }
  }

  return found
}

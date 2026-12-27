import { lastAt } from '@brawltome/replay-core'

// a value of the timeline as it changed: [step, value] in order
export type Series<Value> = Array<[number, Value]>

// the steps within a stretch at which the value turned to the one asked for
export function turnsTo<Value>(series: Series<Value>, value: Value, fromStep: number, toStep: number): number[] {
  return series.filter(([step, now]) => now === value && step >= fromStep && step <= toStep).map(([step]) => step)
}

// the step the next value begins after the one at a step, or null when it holds to the end
export function nextChange<Value>(series: Series<Value>, step: number): number | null {
  return series[lastAt(series, step) + 1]?.[0] ?? null
}

// the step a move began, back over the parts it goes through, as SpearNeutral before SpearNeutralCombo
export function moveStart(moves: Series<string>, step: number): number {
  let index = lastAt(moves, step)

  while (index > 0 && moves[index - 1]?.[1]) {
    index -= 1
  }

  return moves[Math.max(index, 0)]?.[0] ?? step
}

// the step a move and its parts are over: the next time the player does nothing
export function moveEnd(moves: Series<string>, step: number): number {
  const rest = moves.find(([at, move]) => at > step && !move)

  return rest?.[0] ?? Infinity
}

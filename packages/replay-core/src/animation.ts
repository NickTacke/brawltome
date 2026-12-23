// what a timeline's animation and transform lists show at a step. no Node APIs
import { lastAt } from './steps.ts'

export type AnimationRun = [step: number, animation: number | null, frame: number, framesPerStep: number]

// [step, a, b, c, d, x, y]
export type TransformKey = [number, number, number, number, number, number, number]

// how many frames an animation has in a look
export type FrameCount = (animationIndex: number, look: string) => number

export type ShownFrame = { animationIndex: number; frame: number }

// shownFrameAt is the animation shown at a whole step and its frame, held on the last one when frameCount is given, or
// undefined for none
export function shownFrameAt(
  runs: AnimationRun[],
  step: number,
  look: string,
  frameCount?: FrameCount,
): ShownFrame | undefined {
  const run = runs[lastAt(runs, step)]

  if (!run || run[1] === null) {
    return undefined
  }

  const [start, animationIndex, first, framesPerStep] = run
  const frame = Math.max(0, Math.floor(first + framesPerStep * (step - start) + 1e-9))
  const count = frameCount?.(animationIndex, look)

  return { animationIndex, frame: count !== undefined && count > 0 ? Math.min(frame, count - 1) : frame }
}

// keyAt interpolates [step, ...values] keys in a straight line between the two around a step (steps may be
// fractional); before the first and after the last it holds
export function keyAt(keys: ReadonlyArray<readonly [number, ...number[]]>, step: number, into: number[]): boolean {
  if (keys.length === 0) {
    return false
  }

  const i = lastAt(keys, step)
  const a = keys[Math.max(0, i)]
  const b = keys[Math.min(keys.length - 1, i + 1)]
  const t = i < 0 || b[0] === a[0] ? 0 : Math.min(1, (step - a[0]) / (b[0] - a[0]))

  for (let v = 1; v < a.length; v++) {
    into[v - 1] = a[v] + (b[v] - a[v]) * t
  }

  return true
}

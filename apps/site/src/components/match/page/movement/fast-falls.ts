import type { ReplayTimelineInput, Timeline } from '@brawltome/replay-core'
import { valueAt, velocityAt } from '@brawltome/replay-core'

type Run = { from: number; to: number }

// the stretches in which the game asked for the fast fall of a player: down held in the air
function runsOf(source: ReplayTimelineInput, series: Array<[number, boolean]>): Run[] {
  return series.flatMap(([from, isOn], index) => (isOn ? [{ from, to: series[index + 1]?.[0] ?? source.endStep }] : []))
}

// between two stretches a player went on with the same fall unless they landed, stopped or went up, or lost the
// stock. another animation, a swing most of all, can take the fast fall's place for a moment, and that is no second fall
function isSameFall(source: ReplayTimelineInput, timeline: Timeline, slot: number, from: number, to: number): boolean {
  const { inAir, status } = source.state.find((own) => own.slot === slot) ?? {}

  for (let step = from; step <= to; step += 1) {
    const hasLanded = valueAt(inAir, step) === false
    const isOut = valueAt(status, step) === 'ko'
    const hasStopped = step < to && (velocityAt(timeline, slot, step)?.y ?? 1) <= 0

    if (hasLanded || isOut || hasStopped) {
      return false
    }
  }

  return true
}

// the steps at which a player began to fall fast, once for every fall. null where the timeline doesn't tell
export function fastFallStepsOf(source: ReplayTimelineInput, timeline: Timeline, slot: number): number[] | null {
  const series = source.motion?.find((own) => own.slot === slot)?.fastFall

  if (!series) {
    return null
  }

  const steps: number[] = []
  let last: Run | undefined

  for (const run of runsOf(source, series)) {
    if (!last || !isSameFall(source, timeline, slot, last.to, run.from)) {
      steps.push(run.from)
    }

    last = run
  }

  return steps
}

import type { ReplayClip } from '@brawltome/replay-viewer'
import type { ViewerClock } from '../../viewer/use-viewer-review'
import { stepOfTime } from '../../viewer/use-viewer-review'

// what is seen before the first hit, and after the last or the KO, as in the clip the viewer itself starts from
const leadInMs = 3000
const holdMs = 2000

// a moment of the match as a clip to save. the viewer keeps it inside the match
export function savedClipOf(clock: ViewerClock, { startMs, endMs }: { startMs: number; endMs: number }): ReplayClip {
  return { fromStep: stepOfTime(clock, startMs - leadInMs), toStep: stepOfTime(clock, endMs + holdMs) }
}

// the same clip from another time on
export function clipFrom(clock: ViewerClock, { fromStep, toStep }: ReplayClip, timeMs: number): ReplayClip {
  const step = stepOfTime(clock, timeMs)

  return { fromStep: step, toStep: step + toStep - fromStep }
}

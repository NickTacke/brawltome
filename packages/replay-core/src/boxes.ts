// reads the planned fields (src/planned.ts) at a step. each returns nothing for a timeline that doesn't carry the
// field, so a viewer can call them on any timeline. no Node APIs
import type { BoxFrame, Launch } from './planned.ts'
import type { Timeline } from './timeline.ts'

// the frames of the step, from a list in step order
function framesAt(frames: BoxFrame[] | undefined, step: number): BoxFrame[] {
  if (!frames || frames.length === 0) {
    return []
  }

  const whole = Math.floor(step)
  let low = 0
  let high = frames.length

  while (low < high) {
    const middle = (low + high) >> 1

    if (frames[middle].step < whole) {
      low = middle + 1
    } else {
      high = middle
    }
  }

  const found: BoxFrame[] = []

  for (let index = low; index < frames.length && frames[index].step === whole; index++) {
    found.push(frames[index])
  }

  return found
}

export const hitboxesAt = (timeline: Timeline, step: number) => framesAt(timeline.hitboxes, step)

export const hurtboxesAt = (timeline: Timeline, step: number) => framesAt(timeline.hurtboxes, step)

// launchesAt lists the launches whose target is still stunned at a step, with how far through the stun they are
export function launchesAt(timeline: Timeline, step: number): Array<{ launch: Launch; progress: number }> {
  const found: Array<{ launch: Launch; progress: number }> = []

  for (const launch of timeline.launches ?? []) {
    const since = step - launch.step

    if (since < 0 || since > launch.stunSteps) {
      continue
    }

    found.push({ launch, progress: launch.stunSteps === 0 ? 1 : since / launch.stunSteps })
  }

  return found
}

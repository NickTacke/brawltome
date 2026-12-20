// where a player went between two steps, as lines to draw: the position samples in between, cut where the player
// left play (a KO, the respawn) so no line crosses the screen to where they come back. no Node APIs
import { valueAt } from './steps.ts'
import type { Timeline } from './timeline.ts'
import { positionAt } from './timeline.ts'

export type PathPoint = { x: number; y: number; step: number }

function isInPlayAt(status: Array<[number, string]> | undefined, step: number): boolean {
  // a timeline that records no status is in play throughout
  if (!status || status.length === 0) {
    return true
  }

  const value = valueAt(status, Math.floor(step))

  return value === 'live' || value === 'held'
}

// the steps to sample at: both ends, and every sample of the track between them
function sampleSteps(from: number, to: number, start: number, every: number): number[] {
  const steps = [from]
  const first = start + Math.ceil((from - start) / every) * every

  for (let step = Math.max(first, start); step < to; step += every) {
    if (step > from) {
      steps.push(step)
    }
  }

  steps.push(to)

  return steps
}

// pathBetween is a player's path from one step to another (fractional steps allowed), as runs of points; empty when
// the timeline has no track for them
export function pathBetween(timeline: Timeline, slot: number, fromStep: number, toStep: number): PathPoint[][] {
  const track = timeline.positions[String(slot)]

  if (!track || typeof track === 'number' || toStep <= fromStep) {
    return []
  }

  const status = timeline.state[String(slot)]?.status
  const runs: PathPoint[][] = []
  let run: PathPoint[] = []

  for (const step of sampleSteps(fromStep, toStep, track.from, timeline.positions.every)) {
    const position = positionAt(timeline, slot, step)

    if (!position || !isInPlayAt(status, step)) {
      run = []
      continue
    }

    if (run.length === 0) {
      runs.push(run)
    }

    run.push({ x: position.x, y: position.y, step })
  }

  return runs.filter((points) => points.length > 1)
}

import type { PathPoint, Rect, Timeline } from '@brawltome/replay-core'
import { pathBetween } from '@brawltome/replay-core'
import type { ViewerClock } from '../../viewer/use-viewer-review'
import { stepOfTime } from '../../viewer/use-viewer-review'
import type { StoryKo } from '../match-story'
import type { Point } from './point'

// a KO as the way out it really took: the samples from where the killing hit landed, and the path they make up to the
// blast line
export type KoExit = { ko: StoryKo; samples: PathPoint[]; path: Point[] }

// how many of a path's samples the last direction is read over
const headingSamples = 2

// how much further along a direction a line at `edge` lies; never, when it leads away from it
function reachOf(from: number, heading: number, low: number, high: number): number {
  if (heading === 0) {
    return Number.POSITIVE_INFINITY
  }

  return ((heading > 0 ? high : low) - from) / heading
}

// the last sample before a KO is up to a sample's flight short of the line, so the path goes on the way it was heading
export function endOnBlastLine(path: Point[], blast: Rect): Point | null {
  const last = path.at(-1)
  const before = path.at(-1 - headingSamples) ?? path[0]

  if (!last || !before) {
    return null
  }

  const heading = { x: last.x - before.x, y: last.y - before.y }

  const reach = Math.min(
    reachOf(last.x, heading.x, blast.x, blast.x + blast.width),
    reachOf(last.y, heading.y, blast.y, blast.y + blast.height),
  )

  // already past it, or not moving at all
  if (!Number.isFinite(reach) || reach <= 0) {
    return last
  }

  return { x: last.x + heading.x * reach, y: last.y + heading.y * reach }
}

function exitOf(ko: StoryKo, samples: PathPoint[], blast: Rect): KoExit[] {
  const end = endOnBlastLine(samples, blast)

  return end ? [{ ko, samples, path: [...samples, end] }] : []
}

// a KO without a track, as in a damaged replay, has no way out to show
export function readKoExits(kos: StoryKo[], timeline: Timeline, clock: ViewerClock, blast: Rect): KoExit[] {
  return kos.flatMap((ko) => {
    const runs = pathBetween(timeline, ko.victim, stepOfTime(clock, ko.flightFromMs), stepOfTime(clock, ko.timeMs))

    // an earlier run is the life before, when they went out again soon after coming back
    return exitOf(ko, runs.at(-1) ?? [], blast)
  })
}

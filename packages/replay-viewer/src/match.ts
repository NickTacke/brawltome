import type {
  CameraTrack,
  PathPoint,
  Rect,
  ReplayTimelineInput,
  StageGeometry,
  Stock,
  Timeline,
} from '@brawltome/replay-core'
import { cameraBoundsOf, cameraTrack, pathBetween, slotsOf, stocksOf, timelineFromReplay } from '@brawltome/replay-core'
import { slotColor } from './slot-colors'

export type PlayerInfo = { slot: number; name?: string; color?: string }

// everything the viewer works out once per timeline, and the players' names and colours
export type Match = {
  source: ReplayTimelineInput
  timeline: Timeline
  slots: number[]
  bounds: Rect
  // whether the timeline records what an overlay shows
  has: { inputs: boolean; hitboxes: boolean; hurtboxes: boolean; launches: boolean; stun: boolean }
  colors: Map<number, string>
  names: Map<number, string>
}

// the match page draws at one frame per display refresh, and the game's camera updates once per drawn frame
const framesPerSecond = 60

function hasSeries(timeline: Timeline, series: 'input' | 'hitstun'): boolean {
  return Object.values(timeline.state).some((state) => (state[series]?.length ?? 0) > 0)
}

// the level from the viewer's stage prop until the timeline carries its own
function withStage(timeline: Timeline, stage: StageGeometry | undefined): Timeline {
  if (timeline.stage || !stage) {
    return timeline
  }

  return { ...timeline, stage }
}

// prepareMatch does the work that only changes with the timeline or the level
export function prepareMatch(source: ReplayTimelineInput, stage: StageGeometry | undefined): Match {
  const timeline = withStage(timelineFromReplay(source), stage)
  const slots = slotsOf(timeline)
  const bounds = cameraBoundsOf(timeline)

  const has = {
    inputs: hasSeries(timeline, 'input'),
    hitboxes: (timeline.hitboxes?.length ?? 0) > 0,
    hurtboxes: (timeline.hurtboxes?.length ?? 0) > 0,
    launches: (timeline.launches?.length ?? 0) > 0,
    stun: hasSeries(timeline, 'hitstun'),
  }

  return withPlayers({ source, timeline, slots, bounds, has, colors: new Map(), names: new Map() }, [])
}

const cameras = new WeakMap<Timeline, Map<number, CameraTrack>>()

// a slider can ask for a new speed every frame, and each track covers the whole match
const keptCameraSpeeds = 4

// cameraFor plays the camera through the whole match at a speed: the game eases it once per drawn frame, and a frame
// runs more steps the faster the replay plays, so each speed has its own track, built once and kept
export function cameraFor(match: Match, speed: number): CameraTrack {
  const bySpeed = cameras.get(match.timeline) ?? new Map<number, CameraTrack>()
  const track = bySpeed.get(speed) ?? cameraTrack(match.timeline, match.bounds, { fps: framesPerSecond, speed })

  // the map keeps insertion order, so the first key is the speed used longest ago
  bySpeed.delete(speed)
  bySpeed.set(speed, track)

  const oldest = bySpeed.keys().next().value

  if (bySpeed.size > keptCameraSpeeds && oldest !== undefined) {
    bySpeed.delete(oldest)
  }

  cameras.set(match.timeline, bySpeed)

  return track
}

// withPlayers names and colours each slot from the viewer's players prop, else P1, P2 in the viewer's palette
export function withPlayers(match: Match, players: PlayerInfo[]): Match {
  const infoOf = (slot: number) => players.find((player) => player.slot === slot)
  const colors = new Map(match.slots.map((slot) => [slot, infoOf(slot)?.color ?? slotColor(slot)]))
  const names = new Map(match.slots.map((slot) => [slot, infoOf(slot)?.name ?? `P${slot}`]))

  return { ...match, colors, names }
}

// runsUntil cuts a path at a step, for the part of it a player has already been along
export function runsUntil(runs: PathPoint[][], step: number): PathPoint[][] {
  const cut = runs.map((run) => run.filter((point) => point.step <= step))

  return cut.filter((run) => run.length > 1)
}

// one life's path, for the path overlay
export type StockPath = Stock & { runs: PathPoint[][] }

// every player's path, stock by stock: the path overlay shows the stock the shown step is in up to that step, since
// the whole match draws over itself until nothing reads
export function stockPaths(match: Match): Map<number, StockPath[]> {
  const { timeline } = match

  const pathsOf = (slot: number) =>
    stocksOf(timeline, slot).map((stock) => ({
      ...stock,
      runs: pathBetween(timeline, slot, stock.fromStep, stock.toStep),
    }))

  return new Map(match.slots.map((slot) => [slot, pathsOf(slot)]))
}

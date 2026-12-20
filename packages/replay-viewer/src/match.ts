import type { CameraTrack, PathPoint, Rect, ReplayTimelineInput, StageGeometry, Timeline } from '@brawltome/replay-core'
import { cameraBoundsOf, cameraTrack, pathBetween, slotsOf, timelineFromReplay } from '@brawltome/replay-core'
import { slotColor } from './slot-colors'

export type PlayerInfo = { slot: number; name?: string; color?: string }

// everything the viewer works out once per timeline, and the players' names and colours
export type Match = {
  source: ReplayTimelineInput
  timeline: Timeline
  slots: number[]
  bounds: Rect
  camera: CameraTrack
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

// prepareMatch does the work that only changes with the timeline or the level: the camera plays the whole match
export function prepareMatch(source: ReplayTimelineInput, stage: StageGeometry | undefined): Match {
  const timeline = withStage(timelineFromReplay(source), stage)
  const slots = slotsOf(timeline)
  const bounds = cameraBoundsOf(timeline)
  const camera = cameraTrack(timeline, bounds, { fps: framesPerSecond })

  const has = {
    inputs: hasSeries(timeline, 'input'),
    hitboxes: (timeline.hitboxes?.length ?? 0) > 0,
    hurtboxes: (timeline.hurtboxes?.length ?? 0) > 0,
    launches: (timeline.launches?.length ?? 0) > 0,
    stun: hasSeries(timeline, 'hitstun'),
  }

  return withPlayers({ source, timeline, slots, bounds, camera, has, colors: new Map(), names: new Map() }, [])
}

// withPlayers names and colours each slot from the viewer's players prop, else P1, P2 in the viewer's palette
export function withPlayers(match: Match, players: PlayerInfo[]): Match {
  const infoOf = (slot: number) => players.find((player) => player.slot === slot)
  const colors = new Map(match.slots.map((slot) => [slot, infoOf(slot)?.color ?? slotColor(slot)]))
  const names = new Map(match.slots.map((slot) => [slot, infoOf(slot)?.name ?? `P${slot}`]))

  return { ...match, colors, names }
}

// every player's path over the whole match, for the full path overlay
export function fullPaths(match: Match): Map<number, PathPoint[][]> {
  const { timeline } = match

  return new Map(match.slots.map((slot) => [slot, pathBetween(timeline, slot, timeline.startStep, timeline.endStep)]))
}

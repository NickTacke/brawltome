import type {
  CameraTrack,
  PathPoint,
  Rect,
  ReplayEvent,
  ReplayTimelineInput,
  Stock,
  Timeline,
} from '@brawltome/replay-core'
import {
  CAMERA,
  cameraBoundsOf,
  cameraTrack,
  collisionBoundsOf,
  pathBetween,
  slotsOf,
  stocksOf,
  timelineFromReplay,
} from '@brawltome/replay-core'
import type { Head } from './head'
import { slotColor } from './slot-colors'

// side groups teammates, as the replay's match lists them
export type PlayerInfo = {
  slot: number
  name?: string
  color?: string
  side?: number
  portraitUrl?: string | null
  tilePictureUrl?: string | null
  head?: Head
  // the points a timed match ended with, as the game has them
  score?: number | null
}

// everything the viewer works out once per timeline, and the players' names and colours
export type Match = {
  source: ReplayTimelineInput
  timeline: Timeline
  slots: number[]
  bounds: Rect
  // whether the timeline records what an overlay shows
  has: {
    knockouts: boolean
    shakes: boolean
    sidekicks: boolean
    inputs: boolean
    hitboxes: boolean
    stage: boolean
    hurtboxes: boolean
    launches: boolean
    stun: boolean
  }
  colors: Map<number, string>
  names: Map<number, string>
  // the legends' portraits, for the slots the page has one of
  portraits: Map<number, string>
  // the players' heads from the match's art, for the slots it has one of
  heads: Map<number, Head>
  // the pictures of the players' tiles, for the slots the page has one of
  tilePictures: Map<number, string>
  // the points a timed match ended with, for the slots the page has them of
  scores: Map<number, number>
  // the slots with teammates next to each other, for anything that lists the players
  teamOrder: number[]
  // the same slots, a list for each team. without teams everyone is in one
  teams: number[][]
  // the box around the level's collision lines, which the camera takes as its floor
  floor: Rect | undefined
}

// the match page draws at one frame per display refresh, and the game's camera updates once per drawn frame
const framesPerSecond = 60

// false for a player who fell out alone
export function isByAnother({ type, player, killer }: ReplayEvent): boolean {
  return type === 'ko' && typeof killer === 'number' && killer !== player
}

function hasSeries(timeline: Timeline, series: 'input' | 'hitstun'): boolean {
  return Object.values(timeline.state).some((state) => (state[series]?.length ?? 0) > 0)
}

// prepareMatch does the work that only changes with the timeline
export function prepareMatch(source: ReplayTimelineInput): Match {
  const timeline = timelineFromReplay(source)
  const slots = slotsOf(timeline)
  const bounds = cameraBoundsOf(timeline)
  const floor = timeline.stage ? collisionBoundsOf(timeline.stage) : undefined

  const has = {
    knockouts: source.events?.some(isByAnother) ?? false,
    shakes: timeline.shakes !== undefined,
    sidekicks: timeline.sidekicks !== undefined,
    inputs: hasSeries(timeline, 'input'),
    hitboxes: (source.hitboxes?.length ?? 0) > 0,
    stage: (timeline.stage?.platforms?.length ?? 0) > 0,
    hurtboxes: Object.keys(timeline.hurtboxes ?? {}).length > 0,
    launches: (timeline.launches?.length ?? 0) > 0,
    stun: hasSeries(timeline, 'hitstun'),
  }

  const prepared = {
    source,
    timeline,
    slots,
    bounds,
    has,
    colors: new Map(),
    names: new Map(),
    portraits: new Map(),
    heads: new Map(),
    tilePictures: new Map(),
    scores: new Map(),
    teamOrder: slots,
    teams: [slots],
    floor,
  }

  return withPlayers(prepared, [])
}

const cameras = new WeakMap<Timeline, Map<string, CameraTrack>>()

// a slider can ask for a new speed every frame, and each track covers the whole match
const keptCameraSpeeds = 4

// the game's camera fits its view to the screen's shape; the viewer's frame stands in for a 1080p screen of that shape
function screenOf(aspectRatio: number) {
  const { width } = CAMERA.screen

  return { width, height: Math.round(width / aspectRatio) }
}

// cameraFor plays the camera through the whole match at a speed and frame shape: the game eases it once per drawn
// frame, and a frame runs more steps the faster the replay plays, so each speed has its own track, built once and kept
export function cameraFor(match: Match, speed: number, aspectRatio: number): CameraTrack {
  const key = `${speed}:${aspectRatio}`
  const kept = cameras.get(match.timeline) ?? new Map<string, CameraTrack>()
  const options = { fps: framesPerSecond, speed, floor: match.floor, screen: screenOf(aspectRatio) }
  const track = kept.get(key) ?? cameraTrack(match.timeline, match.bounds, options)

  // the map keeps insertion order, so the first key is the one used longest ago
  kept.delete(key)
  kept.set(key, track)

  const oldest = kept.keys().next().value

  if (kept.size > keptCameraSpeeds && oldest !== undefined) {
    kept.delete(oldest)
  }

  cameras.set(match.timeline, kept)

  return track
}

// a little room past the outer blast zone, in level units, so its line isn't cut by the frame's edge
const blastZoneRoom = 40

// wholeStageView is the camera bounds, or the blast zones and the room past them while those are drawn
export function wholeStageView(match: Match, isShowingBlastZones: boolean): Rect {
  const zones = match.timeline.stage?.blastZones

  if (!isShowingBlastZones || !zones) {
    return match.bounds
  }

  const margin = (zones.extra ?? 0) + blastZoneRoom

  return {
    x: zones.x - margin,
    y: zones.y - margin,
    width: zones.width + margin * 2,
    height: zones.height + margin * 2,
  }
}

// bySlot keeps what each slot has, without the slots that have nothing
function bySlot<Value>(slots: number[], valueOf: (slot: number) => Value | null | undefined): Map<number, Value> {
  return new Map(
    slots.flatMap((slot): Array<[number, Value]> => {
      const value = valueOf(slot)

      return value === null || value === undefined || value === '' ? [] : [[slot, value]]
    }),
  )
}

// withPlayers names and colours each slot from the replay's players, else P1, P2 in the viewer's palette
export function withPlayers(match: Match, players: PlayerInfo[]): Match {
  const infoOf = (slot: number) => players.find((player) => player.slot === slot)
  const colors = new Map(match.slots.map((slot) => [slot, infoOf(slot)?.color ?? slotColor(slot)]))
  const names = new Map(match.slots.map((slot) => [slot, infoOf(slot)?.name?.trim() || `P${slot}`]))

  const portraits = bySlot(match.slots, (slot) => infoOf(slot)?.portraitUrl)
  const heads = bySlot(match.slots, (slot) => infoOf(slot)?.head)
  const tilePictures = bySlot(match.slots, (slot) => infoOf(slot)?.tilePictureUrl)
  const scores = bySlot(match.slots, (slot) => infoOf(slot)?.score)

  const sideOf = (slot: number) => infoOf(slot)?.side ?? 0
  const teamOrder = [...match.slots].sort((left, right) => sideOf(left) - sideOf(right) || left - right)

  const sides = [...new Set(teamOrder.map(sideOf))].map((side) => teamOrder.filter((slot) => sideOf(slot) === side))
  const teams = sides.some((side) => side.length > 1) ? sides : [teamOrder]

  return { ...match, colors, names, portraits, heads, tilePictures, scores, teamOrder, teams }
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

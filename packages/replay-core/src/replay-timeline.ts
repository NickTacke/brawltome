// the replay api's timeline (GET /v1/replays/{id}/timeline, version 1) and its conversion to the line shape
// the rest of this package reads. the api lists players and tracks by slot and names animations as objects; a line
// keys them by slot and names animations as [class, name]. no Node APIs
import type { AnimationRun } from './animation.ts'
import { keepTurning } from './falling-items.ts'
import { hurtboxTracksOf } from './hurtboxes.ts'
import { motionTracksOf } from './motion.ts'
import type { Sidekick, SidekickState } from './sidekicks.ts'
import { stageFromReplay } from './stage.ts'
import type { LineObject, Timeline } from './timeline.ts'
import type { LevelTint } from './tint.ts'

type Series<Value> = Array<[number, Value]>

export type AnimationName = { class: string; name: string }

export type ReplayLook = {
  customArt: Array<{ file: string; name: string; artType: number; right: boolean }>
  colorSwaps: Array<{ from: number; to: number; artType: number }>
}

export type ReplayPlayerState = {
  slot: number
  animation: AnimationRun[]
  status?: Series<string>
  damage?: Series<number>
  stocks?: Series<number>
  weapon?: Series<string>
  move?: Series<string>
  facingRight?: Series<boolean>
  inAir?: Series<boolean>
  onWall?: Series<boolean>
  hitstun?: Series<boolean>
  dodging?: Series<boolean>
  gravityCancel?: Series<boolean>
  airJumpsUsed?: Series<number>
  invulnerable?: Series<boolean>
  afterRespawn?: Series<boolean>
  lastHit?: Series<number>
  input?: Series<string[]>
  look?: Series<number>
  order?: Series<number>
}

export type ReplayObject = {
  from: number
  to: number
  owner: number | null
  follows?: number | null
  file: string
  class: string
  look?: number | null
  behind?: boolean
  order?: Series<number>
  animation: AnimationRun[]
  transform: Array<[number, number, number, number, number, number, number]>
  alpha?: Series<number>
  // the level's colour on a companion, null for any other object
  tint?: LevelTint | null
}

// the sidekick a player has. area is [x, y, width, height], where it flies while it waits; transform is there only
// while it carries, drops or passes, since the game draws it by the camera the rest of the time
export type ReplaySidekick = {
  slot: number
  file: string
  class: string
  look: number | null
  tint: LevelTint | null
  area: [number, number, number, number]
  states: Series<SidekickState>
  animation: AnimationRun[]
  transform: Array<[number, number, number, number, number, number, number]>
}

// a ko names the player knocked out and who did it, null for nobody. a hit names who landed it, on whom, with what and
// for how much
export type ReplayEvent = {
  step: number
  type: string
  player?: number
  killer?: number | null
  attacker?: number
  target?: number
  move?: string | null
  damage?: number
  teamDamage?: boolean
  teamKo?: boolean
}

// [x1, y1, x2, y2]
type CollisionLine = [number, number, number, number]

// the level as the game uses it, in level units, y down, read at `step`
export type ReplayStage = {
  step: number
  // [type, name], such as [1, 'HardCollision']
  collisionTypes: Array<[number, string]>
  // from and to are left out when the line was there from `step` or to the end. a moving line has [step, ...line]
  // keys, straight between them, held at the last
  collisions: Array<{
    type: number
    line: CollisionLine
    from?: number
    to?: number
    moves?: Array<[number, ...CollisionLine]>
  }>
  // [x, y, initial], initial for where the match starts
  respawns: Array<[number, number, boolean]>
  // [x, y, width, height]
  cameraBounds: [number, number, number, number]
  // where a player in hitstun is knocked out; one not in hitstun has extra more past each side that isn't hard, and
  // past the top only when softTop. without softTop, when the top counts for them depends on a state not recorded
  blastZones?: {
    left: number
    top: number
    right: number
    bottom: number
    extra: number
    hardLeft: boolean
    hardRight: boolean
    softTop: boolean
  }
}

// a player's place (the feet, as positions) and velocity at every step from `from`. each list holds whole numbers,
// each the change since the last step that had a value (the first from 0), null for a step the game held no number
// for: the running sum is the place in tenths of a level unit, the velocity in hundredths of a level unit per 1/24 s
export type ReplayMotion = {
  slot: number
  from: number
  x: Array<number | null>
  y: Array<number | null>
  vx: Array<number | null>
  vy: Array<number | null>
  fastFall: Series<boolean>
}

// [part, x, y, radiusX, radiusY]: the part's index in the move's per-part lists, its centre and half its width and
// height, in level units
type HitboxPart = [number, number, number, number, number]

// one use of a move: the parts the game asked about at each step from `from`, in a row
export type ReplayHitboxRun = { player: number; move: string; from: number; steps: HitboxPart[][] }

// a player's hurtbox, a capsule, at every step from `from`, each list in the same deltas as ReplayMotion: the running
// sums are one end of the capsule's line, the line to its other end and the radius, in tenths of a level unit. null
// for a step the game didn't test the player at
export type ReplayHurtbox = {
  slot: number
  from: number
  x: Array<number | null>
  y: Array<number | null>
  lineX: Array<number | null>
  lineY: Array<number | null>
  radius: Array<number | null>
}

// a hit that knocked a player back. angle is in degrees, 0 right and 90 up (against the level's y); attacker is 0
// when no player hit; di is empty and angleBeforeDi null when the game didn't turn the impulse
export type ReplayLaunch = {
  step: number
  attacker: number
  victim: number
  move: string
  strength: number
  angle: number
  stunMs: number
  di: string
  angleBeforeDi: number | null
}

// a move a player started. flags are the game's 32 bits for it, unsigned and unnamed; parent is the index in casts of
// the earlier part of the same attack (SpearNeutral before SpearNeutralCombo), not the previous attack pressed
export type ReplayCast = {
  step: number
  player: number
  move: string
  powerId: number
  flags: number
  exhausted: boolean
  parent: number | null
}

// what the game asked its sound engine for: the names of its sound events, each once, and [step, name, strength,
// stopStep] for each sound in step order. name is an index into names, strength how hard the hit is that it's the sound
// of and stopStep where the game ends it, null or left out for a sound without them
export type ReplaySounds = {
  names: string[]
  played: Array<[number, number, (number | null)?, (number | null)?]>
}

// what this package reads of a ReplayTimeline. @brawltome/api-client's ReplayTimeline fits it as it is
export type ReplayTimelineInput = {
  version?: number
  stepMs: number
  startStep: number
  endStep: number
  stepZeroTime?: number | null
  events?: ReplayEvent[]
  positions: { every: number; slots: Array<{ slot: number; from: number; x: number[]; y: number[] }> }
  state: ReplayPlayerState[]
  animations: AnimationName[]
  playerLooks?: ReplayLook[]
  objects?: ReplayObject[]
  objectAnimations?: AnimationName[]
  objectLooks?: ReplayLook[]
  // null from older parser versions, whose camera bounds cameraBoundsOf guesses from the players
  stage?: ReplayStage | null
  // null from older parser versions. motion, hurtboxes and launches are read into the Timeline; hitboxes are read from
  // here as they are
  motion?: ReplayMotion[] | null
  hitboxes?: ReplayHitboxRun[] | null
  hurtboxes?: ReplayHurtbox[] | null
  launches?: ReplayLaunch[] | null
  // null from older parser versions. not read into the Timeline
  casts?: ReplayCast[] | null
  // null from older parser versions
  shakes?: Series<number> | null
  sidekicks?: ReplaySidekick[] | null
  // null from older parser versions. not read into the Timeline
  sounds?: ReplaySounds | null
}

const nameOf = (animation: AnimationName): [string, string] => [animation.class, animation.name]

function objectOf(object: ReplayObject, animations: AnimationName[]): LineObject {
  const line: LineObject = {
    from: object.from,
    to: object.to,
    owner: object.owner,
    file: object.file,
    class: object.class,
    animation: keepTurning(object.animation, object.to, (index) => animations[index]?.name),
    transform: object.transform,
  }

  if (object.look !== undefined && object.look !== null) {
    line.look = object.look
  }

  if (object.behind) {
    line.behind = true
  }

  if (object.order && object.order.length > 0) {
    line.order = object.order
  }

  if (object.alpha && object.alpha.length > 0) {
    line.alpha = object.alpha
  }

  if (object.tint) {
    line.tint = object.tint
  }

  return line
}

function sidekickOf({ look, tint, area: [x, y, width, height], ...sidekick }: ReplaySidekick): Sidekick {
  return { ...sidekick, area: { x, y, width, height }, look: look ?? undefined, tint: tint ?? undefined }
}

function stateOf(players: ReplayPlayerState[]): Timeline['state'] {
  const state: Timeline['state'] = {}

  for (const { slot, ...series } of players) {
    state[String(slot)] = series
  }

  return state
}

function positionsOf(positions: ReplayTimelineInput['positions']): Timeline['positions'] {
  const tracks: Timeline['positions'] = { every: positions.every }

  for (const { slot, from, x, y } of positions.slots) {
    tracks[String(slot)] = { from, x, y }
  }

  return tracks
}

// timelineFromReplay reads a replay api timeline into the shape poseAt, objectsAt, cameraTrack and the rest take. the
// arrays are shared with the input, not copied
export function timelineFromReplay(replay: ReplayTimelineInput): Timeline {
  const objectAnimations = replay.objectAnimations ?? []

  const timeline: Timeline = {
    stepMs: replay.stepMs,
    startStep: replay.startStep,
    endStep: replay.endStep,
    animations: replay.animations.map(nameOf),
    state: stateOf(replay.state),
    positions: positionsOf(replay.positions),
    objectAnimations: objectAnimations.map(nameOf),
    objects: (replay.objects ?? []).map((object) => objectOf(object, objectAnimations)),
  }

  if (replay.stage) {
    timeline.stage = stageFromReplay(replay.stage)
  }

  if (replay.motion && replay.motion.length > 0) {
    timeline.motion = motionTracksOf(replay.motion)
  }

  if (replay.hurtboxes && replay.hurtboxes.length > 0) {
    timeline.hurtboxes = hurtboxTracksOf(replay.hurtboxes)
  }

  if (replay.launches && replay.launches.length > 0) {
    timeline.launches = replay.launches
  }

  if (replay.shakes && replay.shakes.length > 0) {
    timeline.shakes = replay.shakes
  }

  if (replay.sidekicks && replay.sidekicks.length > 0) {
    timeline.sidekicks = replay.sidekicks.map(sidekickOf)
  }

  // tints are worked out only when the clock is known at all (src/tint.ts)
  if (typeof replay.stepZeroTime === 'number') {
    timeline.stepZeroTime = replay.stepZeroTime
  }

  return timeline
}

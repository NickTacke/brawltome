// the game's camera (Camera.hx in its code, the class `_-M2v` in 11.00), worked out from a replay line: the rectangle of
// the level it shows at each step. no Node APIs. CAMERA below has each rule with where it is in the game's code; the
// offsets are into `_-M2v._-452`, its update, as `bhnative dump --code` prints it
//
// the update runs once per drawn frame, after that frame's steps, and only when a step ran (`_-D5k._-F4J` calls it
// with the last step's time; it returns at once for a time it has seen, 0x0149). its rates are per update, not per
// millisecond: tuned once for a 16 ms step (0.384, `_-519._-G4c`, is 24 frames a second over a 16 ms step), never
// scaled by the frame's time. at 60 frames a second and 62.5 steps, one step in 25 shares its frame with the next and
// gets no update of its own
//
// a replay's speed changes how many steps a frame runs, not how often the camera updates: the replay clock moves by
// the frame's time times the speed (`_-D5k._-763` 0x0318-0x04b4). so at 2x the camera eases once for every two steps,
// and at 0.5x once a step but only every other frame. the half second's hold is timed by the real clock
// (`_-D5k._-w3Q`), so it lasts twice as many steps at 2x and half as many at 0.5x. `cameraTrack` takes the frame rate
// and the speed, and plays the camera as the game would at them

import type { Rect } from './geometry.ts'
import { ITEM_HEIGHTS } from './item-heights.ts'
import type { MotionTrack } from './motion.ts'
import { positionAt } from './motion.ts'

export const CAMERA = {
  // where a player is framed from: x, and y this far above their feet (the entity's own camera point, which the game
  // keeps 80 units above its position)
  aimY: -80,
  // room about each player, sideways and up or down (`_-M2v._-E4v`, `_-q1k`, set by `_-K52`)
  roomX: 480,
  roomY: 270,
  // while a player rides the spawn bot back after a KO and stands on it (its state 2 and 3), the bottom has this much
  // more room, but stops at the bottom of the level's collision (0x06b3-0x0757; `_-M2v._-Y1x`)
  spawnBotRoom: 350,
  // weapons, gadgets and crates: room about them (`_-U5l`, `_-X2N`), how far past the view a soft one may pull it each update
  // (`_-s5f`, 25 x 0.384), and how long a dropped item stays framed after it's made (0x0f9e)
  itemRoomX: 320,
  itemRoomY: 180,
  itemReach: 25 * 0.384,
  itemMs: 5000,
  // the window pans this much of the way to the players' middle each update (0x09a1)
  panRate: 0.025,
  // the view's least size (0x0cef), or the screen's in pixels where that's bigger; never more than the bounds
  minWidth: 2100,
  minHeight: 1400,
  // what's kept of a side's way in each update, and the least it moves (0x207b-0x23f8; `_-Z1G` = 1 - 0.384 / 18)
  keep: 1 - 0.384 / 18,
  deadZone: 2.5,
  // how much faster a side may move out each update than the update before, sideways and up or down (`_-ML`, `_-9W`)
  speedUpX: 10.4,
  speedUpY: 5.85,
  // a side moving out by more than this is growing (0x2186)
  growing: -2,
  // the view stays on the window for the match's first 3 seconds, and once 6 seconds are past, holds for half a second
  // after it last grew (0x2489-0x2557)
  stillMs: 3000,
  settleMs: 6000,
  holdMs: 500,
  stepMs: 16,
  // a player knocked out of their last stock is framed this many steps more (1500 ms), until the stock mode hides them
  // (`_-S6O._-f58` sets Entity's flag `_-33N`, which the update skips at 0x07f2)
  eliminatedSteps: 94,
  // a 1080p screen, headless and the commonest
  screen: { width: 1920, height: 1080 },
}

export type CameraTimeline = {
  endStep: number
  state: Record<string, { status?: Array<[number, string]> }>
  positions: { every: number } & Record<string, { from: number; x: number[]; y: number[] } | number>
  // where each player is at every step. without it the camera goes by the samples in positions, which miss the turns a
  // player makes between two of them: one of those can start the half second's hold, and the view then lags the game's
  motion?: Record<string, MotionTrack>
  objects?: Array<{
    from: number
    to: number
    class: string
    owner: number | null
    transform: Array<[number, number, number, number, number, number, number]>
    // each run's first step and its place in objectAnimations: how the camera knows a thrown gadget from one that fell
    animation?: Array<[number, number | null, ...unknown[]]>
    alpha?: Array<[number, number]>
  }>
  objectAnimations?: Array<[string, string]>
}

// a player's x and y are their feet
export type CameraInput = {
  players: Array<{ x: number; y: number; onSpawnBot: boolean }>
  // hard: the view takes its room whole, but none below it (a thrown weapon or gadget in flight, in a match of two
  // players); soft: the view grows towards its room by no more than itemReach an update
  items: Array<{ x: number; y: number; hard: boolean }>
}

export type CameraOptions = {
  // the bounding box of the level's collision lines (src/level.ts collisionBounds): the spawn bot's room stops at its
  // bottom, and items are framed inside it
  floor?: Rect
  // the screen in pixels: its shape is the view's, and its size the view's least where it's above 2100 by 1400
  screen?: { width: number; height: number }
  // each weapon, crate and gadget art class's height, where it isn't the one in ITEM_HEIGHTS (src/item-heights.ts): the
  // game frames an item from half its height above where its art is drawn
  itemHeights?: Record<string, number>
  // the screen's frame rate, for a camera updated once per drawn frame as the game's is: a frame that runs two steps
  // updates once, after the second, and the half second's hold is timed by the frame's clock. left out, a frame lasts
  // one step's 16 ms, so at 1x it updates every step, as on a screen of 63 Hz or more
  fps?: number
  // how fast the replay plays, as the game's 0.25, 0.5, 1, 2 and 5: the steps a frame runs are its time times this.
  // left out, 1. zero and less are refused: paused, the game runs no step and its camera stays where it is, and
  // backwards it moves on from wherever a rewind found it, which no track from the match's start can hold
  speed?: number
}

// kept as its sides, as the game's flash.geom.Rectangle sets them
class Box {
  left: number
  top: number
  right: number
  bottom: number
  constructor(r: Rect) {
    this.left = r.x
    this.top = r.y
    this.right = r.x + r.width
    this.bottom = r.y + r.height
  }
  get width() {
    return this.right - this.left
  }
  get height() {
    return this.bottom - this.top
  }
  copy(from: Box) {
    this.left = from.left
    this.top = from.top
    this.right = from.right
    this.bottom = from.bottom
  }
  rect(): Rect {
    return { x: this.left, y: this.top, width: this.width, height: this.height }
  }
}

// growX sets a box's width about its middle, kept inside the window (`_-a1z`); growY its height (`_-R2P`)
function growX(box: Box, width: number, window: Box) {
  box.left = Math.max(window.left, box.left - (width - box.width) / 2)
  if (box.left + width > window.right) {
    box.left = window.right - width
  }

  box.right = box.left + width
}

function growY(box: Box, height: number, window: Box) {
  box.top = Math.max(window.top, box.top - (height - box.height) / 2)
  if (box.top + height > window.bottom) {
    box.top = window.bottom - height
  }

  box.bottom = box.top + height
}

// fit gives a box the screen's shape, growing the side that's short, inside the window (`_-63S`)
function fit(box: Box, aspect: number, window: Box) {
  if (box.width / box.height > aspect) {
    const height = box.width / aspect

    if (height <= window.height) {
      growY(box, height, window)
    } else {
      box.top = window.top
      box.bottom = window.bottom
      growX(box, box.height * aspect, window)
    }
  } else if (box.width / box.height < aspect) {
    const width = box.height * aspect

    if (width < window.width) {
      growX(box, width, window)
    } else {
      box.left = window.left
      box.right = window.right
      growY(box, box.width / aspect, window)
    }
  }
}

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max)

type Sides = { left: number; right: number; top: number; bottom: number }

// fastestOut is how far a side moving out may go this update: no faster than speedUp more than it went the last
const fastestOut = (way: number, lastWay: number, speedUp: number) =>
  Math.max(way, Math.min(lastWay, speedUp) - speedUp)

// easeIn is how far a side moving in goes this update: it keeps `keep` of its way to go, moves at least the dead zone,
// and stops within it
function easeIn(way: number, deadZone: number): number {
  if (way <= deadZone) {
    return 0
  }

  const move = way * CAMERA.keep

  return way - move < deadZone ? way - deadZone : move
}

export class GameCamera {
  readonly view: Box
  private readonly bounds: Box
  private readonly window: Box
  private readonly target: Box
  private readonly floor?: Box
  private readonly aspect: number
  private readonly minWidth: number
  private readonly minHeight: number
  private readonly last: Sides = { left: 0, right: 0, top: 0, bottom: 0 }
  private grewAt = 0
  private started = false

  constructor(bounds: Rect, options: CameraOptions = {}) {
    const screen = options.screen ?? CAMERA.screen

    this.aspect = screen.width / screen.height
    this.bounds = new Box(bounds)
    this.floor = options.floor && new Box(options.floor)
    this.window = windowOf(bounds, this.aspect)
    this.view = new Box(this.window.rect())
    this.target = new Box(bounds)
    this.minWidth = Math.min(Math.max(CAMERA.minWidth, screen.width), bounds.width)
    this.minHeight = Math.min(Math.max(CAMERA.minHeight, screen.height), bounds.height)
  }

  // update moves the camera on after a frame's steps: ms is the time of its last step since the match's first (16 x the
  // step), now the frame's clock in milliseconds, which times the hold (the game's own, `_-D5k._-w3Q`)
  update(ms: number, input: CameraInput, now = ms) {
    // the first update shows the window (`_-K52`, then 0x1b26)
    if (!this.started) {
      this.started = true
      this.grewAt = now

      return
    }

    this.framePlayers(input.players)
    this.panWindow()
    this.keepTargetInWindow()

    for (const item of input.items) {
      this.frameItem(item)
    }

    if (input.items.length > 0) {
      this.keepTargetInWindow()
    }

    const isGrowing = this.easeSides(ms, now)

    // at least the least size, grown about its middle, then the screen's shape (0x241c)
    if (this.target.width < this.minWidth) {
      growX(this.target, this.minWidth, this.window)
    }

    if (this.target.height < this.minHeight) {
      growY(this.target, this.minHeight, this.window)
    }

    fit(this.target, this.aspect, this.window)

    // the view takes the target, unless it's holding (0x250f)
    const isHeld = !isGrowing && ms > CAMERA.settleMs && this.grewAt + CAMERA.holdMs > now

    if (ms >= CAMERA.stillMs && !isHeld) {
      this.view.copy(this.target)
    }
  }

  // framePlayers sets the target to the players, each with their room (0x065c-0x0999), or to the view with none
  private framePlayers(players: CameraInput['players']) {
    const target = this.target

    target.left = Infinity
    target.top = Infinity
    target.right = -Infinity
    target.bottom = -Infinity

    for (const player of players) {
      const y = player.y + CAMERA.aimY

      target.left = Math.min(target.left, player.x - CAMERA.roomX)
      target.right = Math.max(target.right, player.x + CAMERA.roomX)
      target.top = Math.min(target.top, y - CAMERA.roomY)
      target.bottom = Math.max(target.bottom, y + CAMERA.roomY + this.roomBelow(player))
    }

    if (players.length === 0) {
      target.copy(this.view)
    }
  }

  // roomBelow is the room a player riding the spawn bot gets below them, which stops at the bottom of the level's
  // collision (0x06b3-0x0757)
  private roomBelow(player: CameraInput['players'][number]): number {
    if (!player.onSpawnBot || !this.floor) {
      return 0
    }

    const floor = this.floor.bottom

    if (player.y > floor) {
      return -CAMERA.roomY
    }

    if (player.y < floor - CAMERA.spawnBotRoom - CAMERA.roomY) {
      return CAMERA.spawnBotRoom
    }

    return floor - player.y - CAMERA.roomY
  }

  // panWindow pans the window towards the players' middle across, or up and down where it's as wide as the bounds
  // (0x09a1)
  private panWindow() {
    const { window, bounds, target } = this

    if (window.width < bounds.width) {
      const pan = (target.left + target.width / 2 - (window.left + window.width / 2)) * CAMERA.panRate
      const left = clamp(window.left + pan, bounds.left, bounds.right - window.width)

      window.right += left - window.left
      window.left = left

      return
    }

    if (window.height < bounds.height) {
      const pan = (target.top + target.height / 2 - (window.top + window.height / 2)) * CAMERA.panRate
      const top = clamp(window.top + pan, bounds.top, bounds.bottom - window.height)

      window.bottom += top - window.top
      window.top = top
    }
  }

  private keepTargetInWindow() {
    const { window, target } = this

    target.left = Math.max(target.left, window.left)
    target.right = Math.min(target.right, window.right)
    target.top = Math.max(target.top, window.top)
    target.bottom = Math.min(target.bottom, window.bottom)
  }

  // frameItem adds an item's room to the target, its place kept inside the level's collision box (0x0fd4-0x1200)
  private frameItem(item: CameraInput['items'][number]) {
    const { target, view, floor } = this
    const left = (floor ? Math.max(item.x, floor.left) : item.x) - CAMERA.itemRoomX
    const right = (floor ? Math.min(item.x, floor.right) : item.x) + CAMERA.itemRoomX
    const top = item.y - CAMERA.itemRoomY
    const bottom = (floor ? Math.min(item.y, floor.bottom) : item.y) + CAMERA.itemRoomY

    if (item.hard) {
      target.left = Math.min(target.left, left)
      target.right = Math.max(target.right, right)
      target.top = Math.min(target.top, top)

      return
    }

    target.left = Math.min(target.left, Math.max(left, view.left - CAMERA.itemReach))
    target.right = Math.max(target.right, Math.min(right, view.right + CAMERA.itemReach))
    target.top = Math.min(target.top, Math.max(top, view.top - CAMERA.itemReach))
    target.bottom = Math.max(target.bottom, Math.min(bottom, view.bottom + CAMERA.itemReach))
  }

  // easeSides moves each side of the target from the view towards where it is now (0x207b), and says whether the view
  // is growing
  private easeSides(ms: number, now: number): boolean {
    const { target, view } = this

    const ways: Sides = {
      left: target.left - view.left,
      right: view.right - target.right,
      top: target.top - view.top,
      bottom: view.bottom - target.bottom,
    }

    const isGrowing = Object.values(ways).some((way) => way < CAMERA.growing)

    if (isGrowing || ms <= CAMERA.settleMs) {
      this.grewAt = now
    }

    this.limitSpeedUp(ways)

    const deadZoneY = CAMERA.deadZone / this.aspect

    target.left -= easeIn(ways.left, CAMERA.deadZone)
    target.right += easeIn(ways.right, CAMERA.deadZone)
    target.top -= easeIn(ways.top, deadZoneY)
    target.bottom += easeIn(ways.bottom, deadZoneY)
    Object.assign(this.last, ways)

    return isGrowing
  }

  // limitSpeedUp holds a side moving out to no faster than speedUp more than it went the update before (0x21a2)
  private limitSpeedUp(ways: Sides) {
    const { target, view, last } = this

    if (ways.left < 0 && last.left - CAMERA.speedUpX > ways.left) {
      ways.left = fastestOut(ways.left, last.left, CAMERA.speedUpX)
      target.left = view.left + ways.left
    }

    if (ways.right < 0 && last.right - CAMERA.speedUpX > ways.right) {
      ways.right = fastestOut(ways.right, last.right, CAMERA.speedUpX)
      target.right = view.right - ways.right
    }

    if (ways.top < 0 && last.top - CAMERA.speedUpY > ways.top) {
      ways.top = fastestOut(ways.top, last.top, CAMERA.speedUpY)
      target.top = view.top + ways.top
    }

    if (ways.bottom < 0 && last.bottom - CAMERA.speedUpY > ways.bottom) {
      ways.bottom = fastestOut(ways.bottom, last.bottom, CAMERA.speedUpY)
      target.bottom = view.bottom - ways.bottom
    }
  }
}

// windowOf is the camera's first window: the bounds cut to the screen's shape (0x1c59), in their middle across, and at
// their top when they're taller than the screen (the first update's, 0x1d9f)
function windowOf(bounds: Rect, aspect: number): Box {
  const window = new Box(bounds)

  if (bounds.width / bounds.height > aspect) {
    const width = bounds.height * aspect

    window.left = bounds.x + (bounds.width - width) / 2
    window.right = window.left + width
  } else if (bounds.width / bounds.height < aspect) {
    window.bottom = bounds.y + bounds.width / aspect
  }

  return window
}

// cameraOptions are the options an export's manifest.json carries (src/format.ts): the level's collision box and the
// heights of the items the line draws
export const cameraOptions = (manifest: {
  cameraFloor?: Rect
  itemHeights?: Record<string, number>
}): CameraOptions => ({
  ...(manifest.cameraFloor ? { floor: manifest.cameraFloor } : {}),
  ...(manifest.itemHeights ? { itemHeights: manifest.itemHeights } : {}),
})

// steps is the view the game shows at each step, four numbers a step. frameTimes is when each frame that updates the
// camera is drawn, in steps, and frameViews its view, four numbers a frame. at is the view at a step, fractional
// between steps, eased in time between the frames around it
export type CameraTrack = {
  steps: Float64Array
  frameTimes: Float64Array
  frameViews: Float64Array
  at(step: number): Rect | undefined
}

type Key = [number, number, number, number, number, number, number]

type CameraObject = NonNullable<CameraTimeline['objects']>[number]

type Span = { from: number; to: number; hard: boolean }

// a weapon, crate or gadget that pulls at the camera from one step until another
type Item = Span & { keys: Key[]; drop: number }

function keyAt(keys: Key[], step: number): { x: number; y: number } {
  let i = 0

  while (i + 1 < keys.length && keys[i + 1][0] <= step) {
    i++
  }

  const a = keys[i]
  const b = keys[i + 1]

  if (!b || step <= a[0]) {
    return { x: a[5], y: a[6] }
  }

  const t = (step - a[0]) / (b[0] - a[0])

  return { x: a[5] + (b[5] - a[5]) * t, y: a[6] + (b[6] - a[6]) * t }
}

// how long a crate or a gadget waits before it falls (its state 4). a crate's art is drawn while it still waits, this
// many steps after it's made, and a gadget's from when it falls
const spawnWait = 73
const crateLead = 38
// how long an item is framed after it's made
const framedSteps = Math.ceil(CAMERA.itemMs / CAMERA.stepMs)
// a thrown weapon is in flight (its state 1), past the throw's own first steps, until it hits a player, where it hangs
// still for 7 steps, or comes down on the ground and goes on at 50 units a 24th of a second or slower (`_-U3X._-C1D`
// 0x1c2b-0x1cde; `_-WB` is that squared). a faster one bounces or skids on, still in flight. its art shows a landing as
// a turn in its speed, with its new speed two steps later
const throwSteps = 2
const hangSteps = 5
const landingTurn = 5
const bounceSteps = 2
const flightSpeed = 50 * 0.384
// a thrown weapon that fades out once it has lain still is framed, softly, in its last 10 steps (its state 3). one that
// flies out of a knocked out player's hands fades too, but in its state 6, which the camera leaves out
const fadeSteps = 10
const defaultItemHeight = 120
const weaponClass = 'a__AnimationWeapon'
const crateClass = 'a__AnimationWeaponCrate'

// hiddenFromOf is when each player stops being framed, a while after they're eliminated
function hiddenFromOf(timeline: CameraTimeline): Map<string, number> {
  const hiddenFrom = new Map<string, number>()

  for (const [slot, state] of Object.entries(timeline.state)) {
    const eliminated = (state.status ?? []).find(([, name]) => name === 'eliminated')

    if (eliminated) {
      hiddenFrom.set(slot, eliminated[0] + CAMERA.eliminatedSteps)
    }
  }

  return hiddenFrom
}

// botStartAfterKo is the step a knocked out player starts back to the respawn point on the spawn bot: the one before
// the first that moves them away from where the KO left them
function botStartAfterKo(timeline: CameraTimeline, slot: string, koStep: number, until: number): number {
  // from samples alone they seem to move until the first one after the KO
  const { every } = timeline.positions
  const lyingFrom = timeline.motion?.[slot] ? koStep : Math.ceil(koStep / every) * every
  const knockedOutAt = positionAt(timeline, slot, lyingFrom)

  if (!knockedOutAt) {
    return until
  }

  for (let step = lyingFrom + 1; step < until; step++) {
    const { x, y } = positionAt(timeline, slot, step) ?? knockedOutAt

    if (Math.abs(x - knockedOutAt.x) > 0.5 || Math.abs(y - knockedOutAt.y) > 0.5) {
      return step - 1
    }
  }

  return until
}

// spawnBotSpansOf is when a player is on the spawn bot (its states 2 and 3): from where a KO'd player starts back to
// the respawn point, through respawning; before that they wait where they were knocked out (state 1)
function spawnBotSpansOf(timeline: CameraTimeline, slot: string): Array<[number, number]> {
  const status = timeline.state[slot].status ?? []
  const spans: Array<[number, number]> = []

  for (let i = 0; i < status.length; i++) {
    const [from, name] = status[i]
    const to = status[i + 1]?.[0] ?? timeline.endStep + 1

    if (name === 'respawning') {
      spans.push([from, to])
    }

    if (name === 'ko') {
      spans.push([botStartAfterKo(timeline, slot, from, to), to])
    }
  }

  return spans
}

// hangsFrom says whether an object's art stands still from a step on, for longer than it does at the top of its arc
function hangsFrom(keys: Key[], step: number): boolean {
  const start = keyAt(keys, step)

  for (let later = step + 1; later <= step + hangSteps; later++) {
    const { x, y } = keyAt(keys, later)

    if (x !== start.x || y !== start.y) {
      return false
    }
  }

  return true
}

// landsAt says whether a thrown weapon comes down on the ground at a step and goes on too slowly to fly on
function landsAt(keys: Key[], step: number): boolean {
  const [before, now, after] = [step - 1, step, step + bounceSteps].map((each) => {
    const [from, to] = [keyAt(keys, each - 1), keyAt(keys, each)]

    return { x: to.x - from.x, y: to.y - from.y }
  })

  const isTurn = Math.hypot(now.x - before.x, now.y - before.y) > landingTurn

  return isTurn && before.y > 0 && Math.hypot(after.x, after.y) <= flightSpeed
}

// flightEndOf is the step a thrown weapon stops flying: at the latest its last, when it has been caught or is gone
function flightEndOf({ from, to, transform }: CameraObject): number {
  const lastStep = to - 1

  for (let step = from + throwSteps; step < lastStep; step++) {
    if (hangsFrom(transform, step)) {
      return step
    }

    if (step > from + throwSteps && landsAt(transform, step)) {
      return step
    }
  }

  return lastStep
}

// dangerEndOf is the step a thrown gadget stops being a danger, when it lies still, sticks or has hit someone: the game
// plays its Danger animation until then. undefined for a gadget nobody threw
function dangerEndOf(object: CameraObject, animations: Array<[string, string]>): number | undefined {
  const runs = (object.animation ?? []).map(([from, index]) => ({
    from,
    isDanger: index !== null && animations[index]?.[1] === 'Danger',
  }))

  const start = runs.findIndex((run) => run.isDanger)

  if (start < 0) {
    return undefined
  }

  const next = runs.slice(start).find((run) => !run.isDanger)

  return next?.from ?? object.to
}

// one that falls from the sky falls straight down, and one knocked out of a player's hands flies off to a side
const fallsFromSky = ({ transform: [first, second] }: CameraObject) => !second || first[5] === second[5]

// carriedEndOf is the step a sidekick that flies across the stage lets go of its crate, or someone takes it. such a crate
// moves left from the start, where one from the sky falls. undefined for every other item
function carriedEndOf({ class: name, transform }: CameraObject): number | undefined {
  const next = transform.findIndex(([, , , , , x, y], index) => {
    const before = transform[index - 1]

    return before !== undefined && (x >= before[5] || y !== before[6])
  })

  const last = next < 0 ? transform.length - 1 : next - 1

  return name === crateClass && last > 0 ? transform[last][0] + 1 : undefined
}

// skySpanOf is when an item from the sky is framed: from when it falls until 5 seconds after it was made
function skySpanOf(object: CameraObject): Span {
  const made = object.from - (object.class === crateClass ? crateLead : spawnWait)
  const to = Math.min(object.to, made + framedSteps)

  return { from: made + spawnWait, to, hard: false }
}

// duelSpanOf is when an item is framed in a match of two players: a thrown weapon in flight, a thrown gadget while it's
// a danger, a crate or a gadget from the sky, and a crate a sidekick carries, for 5 seconds and at least until it lets go
function duelSpanOf(object: CameraObject, animations: Array<[string, string]>): Span | undefined {
  const { from, to, owner } = object

  const carriedEnd = carriedEndOf(object)

  if (carriedEnd !== undefined) {
    return { from: from - 1, to: Math.max(carriedEnd, Math.min(to, from + framedSteps - 1)), hard: false }
  }

  if (object.class === crateClass) {
    return skySpanOf(object)
  }

  if (object.class.startsWith(weaponClass)) {
    return owner === null ? undefined : { from, to: flightEndOf(object), hard: true }
  }

  const dangerEnd = dangerEndOf(object, animations)

  if (dangerEnd !== undefined) {
    return { from, to: dangerEnd, hard: true }
  }

  return fallsFromSky(object) ? skySpanOf(object) : undefined
}

// fadeSpanOf is when a thrown item is framed in any match: in its last steps as it fades
function fadeSpanOf({ owner, alpha, to }: CameraObject): Span | undefined {
  return owner !== null && alpha?.length ? { from: to - fadeSteps, to, hard: false } : undefined
}

// carriedSpanOf is when a crate is framed in any match because a sidekick carries it across the stage (its state 3),
// from a step before its art is drawn
function carriedSpanOf(object: CameraObject): Span | undefined {
  const to = carriedEndOf(object)

  return to === undefined ? undefined : { from: object.from - 1, to, hard: false }
}

function itemsOfObject(object: CameraObject, timeline: CameraTimeline, options: CameraOptions): Item[] {
  const isWeapon = object.class.startsWith(weaponClass)
  const height = options.itemHeights?.[object.class] ?? ITEM_HEIGHTS[object.class]

  if ((!isWeapon && height === undefined) || object.transform.length === 0) {
    return []
  }

  const isDuel = Object.keys(timeline.state).length === 2
  const span = isDuel ? duelSpanOf(object, timeline.objectAnimations ?? []) : carriedSpanOf(object)
  const spans = [span, fadeSpanOf(object)].filter((each) => each !== undefined)
  const drop = (height ?? defaultItemHeight) / 2

  return spans.map((each) => ({ ...each, keys: object.transform, drop }))
}

function itemAt(item: Item, step: number) {
  if (step < item.from || step >= item.to) {
    return []
  }

  const at = keyAt(item.keys, step)

  return [{ x: at.x, y: at.y - item.drop, hard: item.hard }]
}

export function cameraInputs(timeline: CameraTimeline, options: CameraOptions = {}): (step: number) => CameraInput {
  const slots = Object.keys(timeline.state)
  const hiddenFrom = hiddenFromOf(timeline)
  const spawnBotSpans = new Map(slots.map((slot) => [slot, spawnBotSpansOf(timeline, slot)]))
  const items = (timeline.objects ?? []).flatMap((object) => itemsOfObject(object, timeline, options))

  const playerAt = (slot: string, step: number) => {
    const feet = positionAt(timeline, slot, step)

    if (!feet || step >= (hiddenFrom.get(slot) ?? Infinity)) {
      return []
    }

    const onSpawnBot = (spawnBotSpans.get(slot) ?? []).some(([from, to]) => step >= from && step < to)

    return [{ x: feet.x, y: feet.y, onSpawnBot }]
  }

  return (step: number) => ({
    players: slots.flatMap((slot) => playerAt(slot, step)),
    items: items.flatMap((item) => itemAt(item, step)),
  })
}

// framedItems keeps the items the game frames: a thrown one only inside the bounds' sides and above their bottom
// (0x0f2b)
export function framedItems(input: CameraInput, bounds: Rect): CameraInput {
  const items = input.items.filter(
    (item) =>
      !item.hard || (item.x >= bounds.x && item.x <= bounds.x + bounds.width && item.y < bounds.y + bounds.height),
  )

  return { players: input.players, items }
}

type Pace = { frameMs: number; speed: number }

function paceOf(options: CameraOptions): Pace {
  const speed = options.speed ?? 1

  if (!Number.isFinite(speed) || speed <= 0) {
    throw new RangeError(`camera track: speed must be above 0, got ${speed}`)
  }

  return { frameMs: options.fps ? 1000 / options.fps : CAMERA.stepMs, speed }
}

// clockAt is the real clock at a frame, counted from 1, in whole milliseconds as the game's
const clockAt = (frame: number, pace: Pace) => Math.floor(frame * pace.frameMs + 1)

// stepsRunBy is how many steps have run once the real clock reads now: the replay clock is the real one times the
// speed (`_-D5k._-763` 0x0318-0x04b4), and a step runs for each 16 ms of it (`_-D5k._-F4J` 0x0749)
const stepsRunBy = (now: number, pace: Pace) => Math.floor((now * pace.speed) / CAMERA.stepMs)

// clockWhenRun is the first millisecond of the real clock by which a step has run
function clockWhenRun(step: number, pace: Pace): number {
  const now = Math.ceil(((step + 1) * CAMERA.stepMs) / pace.speed)

  // a speed like 0.7 doesn't divide evenly, and the division can land a millisecond to either side
  if (stepsRunBy(now - 1, pace) > step) {
    return now - 1
  }

  if (stepsRunBy(now, pace) <= step) {
    return now + 1
  }

  return now
}

// frameOf is the frame a step is drawn in: its clock, and whether the step is the frame's last. at 2x two steps share
// each frame; below 1x some frames run no step, and no step is drawn in those
function frameOf(step: number, pace: Pace): { now: number; isLast: boolean } {
  const frame = Math.ceil((clockWhenRun(step, pace) - 1) / pace.frameMs)
  const now = clockAt(frame, pace)

  return { now, isLast: stepsRunBy(now, pace) - 1 === step }
}

// frameTimeOf is when a frame is drawn, on the track's scale of steps: the replay clock at the frame, in steps, less
// one, as a step shows once the replay clock has passed its end. it lies between the frame's last step and the next
const frameTimeOf = (now: number, pace: Pace) => (now * pace.speed) / CAMERA.stepMs - 1

// centredOnLastSteps moves every frame's time back by how far, on average, a frame is drawn after its last step. the
// game shows a frame's view with the players at its last step, and a viewer draws the players at the step it shows,
// so left at their drawing times the views would trail the players by about half a step at 60 fps. moved back by the
// same amount each, the frames keep their even spacing
function centredOnLastSteps(frameTimes: number[]): Float64Array {
  if (frameTimes.length === 0) {
    return new Float64Array()
  }

  const pastLastStep = frameTimes.reduce((sum, time) => sum + (time - Math.floor(time)), 0) / frameTimes.length

  return Float64Array.from(frameTimes, (time) => time - pastLastStep)
}

// binary search; the first frame for a time before every frame
function lastFrameAtOrBefore(frameTimes: Float64Array, time: number): number {
  let low = 0
  let high = frameTimes.length - 1

  while (low < high) {
    const middle = Math.ceil((low + high) / 2)

    if (frameTimes[middle] <= time) {
      low = middle
    } else {
      high = middle - 1
    }
  }

  return low
}

// viewBetweenFrames is a track's view at a time in steps, eased in time between the frames drawn around it. the
// game draws a frame about every 1.07 steps at 60 Hz, so a view kept per step stands still for a step about every 25
// steps and then jumps two steps' worth; kept at its frame's time, the camera moves as evenly as the game drew it
function viewBetweenFrames(frameTimes: Float64Array, frameViews: Float64Array, time: number): Rect | undefined {
  if (frameTimes.length === 0) {
    return undefined
  }

  const before = lastFrameAtOrBefore(frameTimes, time)
  const after = Math.min(frameTimes.length - 1, before + 1)
  const span = frameTimes[after] - frameTimes[before]
  const share = span > 0 ? Math.max(0, Math.min(1, (time - frameTimes[before]) / span)) : 0

  const value = (k: number) =>
    frameViews[before * 4 + k] + (frameViews[after * 4 + k] - frameViews[before * 4 + k]) * share

  return { x: value(0), y: value(1), width: value(2), height: value(3) }
}

// bounds is the level's CameraBounds (LevelDesc, Dynamic.swz); see CameraOptions for the rest
export function cameraTrack(timeline: CameraTimeline, bounds: Rect, options: CameraOptions = {}): CameraTrack {
  const camera = new GameCamera(bounds, options)
  const inputAt = cameraInputs(timeline, options)
  const pace = paceOf(options)
  const steps = new Float64Array((timeline.endStep + 1) * 4)
  const frameTimes: number[] = []
  const frameViews: number[] = []

  for (let step = 0; step <= timeline.endStep; step++) {
    const { now, isLast } = frameOf(step, pace)

    // the steps before a frame's last were never drawn at this pace: they keep the view of the frame before
    if (isLast) {
      camera.update(step * CAMERA.stepMs, framedItems(inputAt(step), bounds), now)
    }

    const view = [camera.view.left, camera.view.top, camera.view.width, camera.view.height]

    steps.set(view, step * 4)

    if (!isLast) {
      continue
    }

    frameTimes.push(frameTimeOf(now, pace))
    frameViews.push(...view)
  }

  // a match too short for a whole frame keeps the view it starts with, as the steps do
  if (frameTimes.length === 0 && timeline.endStep >= 0) {
    frameTimes.push(0)
    frameViews.push(...steps.subarray(0, 4))
  }

  const times = centredOnLastSteps(frameTimes)
  const views = Float64Array.from(frameViews)

  return { steps, frameTimes: times, frameViews: views, at: (step) => viewBetweenFrames(times, views, step) }
}

// steps may be fractional; undefined for an empty track
export const cameraAt = (track: CameraTrack, step: number) => track.at(step)

// viewToCanvas is the matrix taking level units to a canvas width by height pixels that shows the rectangle, centred
// and fitted, the way the game scales its world to the screen
export function viewToCanvas(
  rect: Rect,
  width: number,
  height: number,
): [number, number, number, number, number, number] {
  const scale = Math.min(width / rect.width, height / rect.height)
  const x = (width - rect.width * scale) / 2 - rect.x * scale
  const y = (height - rect.height * scale) / 2 - rect.y * scale

  return [scale, 0, 0, scale, x, y]
}

// backgroundToCanvas is the matrix taking a level's background image (its LevelDesc's Background, at its own width by
// height) to a canvas width by height pixels, as the game draws it: in a layer under the level that the camera never
// moves, scaled once to cover the screen with two pixels to spare on each side, from its top left (`_-M2v._-452`
// 0x1b26-0x1c59). a LevelDesc's AnimatedBackground without Midground="true" is drawn in the same layer, in the image's
// units; with it, it moves with the level
export function backgroundToCanvas(
  image: { width: number; height: number },
  width: number,
  height: number,
): [number, number, number, number, number, number] {
  const scale = image.width / image.height >= width / height ? (height + 4) / image.height : (width + 4) / image.width

  return [scale, 0, 0, scale, -1, -1]
}

// one frame of the match on a canvas: the stage, objects, players and overlays through the art adapter, in the game's
// order. it holds no state, so the same step always draws the same picture
import type { Bubble, DrawnItem, Matrix, ObjectPose, PlayerPose, SidekickPose } from '@brawltome/replay-core'
import {
  bubblesBySlot,
  drawOrderAt,
  hurtboxesAt,
  intoBubble,
  launchesAt,
  objectsAt,
  pathBetween,
  playerStateAt,
  poseAt,
  positionAt,
  shadowsAt,
  shakeAt,
  stockAt,
  viewToCanvas,
} from '@brawltome/replay-core'
import type { BubbleDrawing, PlayerDrawing } from '../art-adapter'
import { hitboxPartsAt } from '../hitbox-runs'
import { runsUntil } from '../match'
import { shortNameOf } from '../short-name'
import { drawNames } from './draw-names'
import type { Point } from './draw-overlays'
import { drawCapsules, drawLaunch, drawPath, drawStun, drawTrail, HURTBOX_STYLE } from './draw-overlays'
import { drawSidekicks, sidekicksIn } from './draw-sidekicks'
import { drawBlastZones, drawCollisions, drawHitboxParts } from './draw-stage-lines'
import { drawFaded } from './faded'
import type { Frame, FrameInput, OverlayFrame, PlayerStillOptions } from './frame'
import { drawSafely, frameCounter, inLevel, lookOf } from './frame'

// the background, the sidekicks that wait before it, and the level over them. art that draws the background and the
// level in one has the sidekicks over both
function drawStage(frame: Frame, sidekicks: SidekickPose[]): boolean {
  const { art, match, step, view, width, height, levelToCanvas, scale, pixelRatio } = frame
  const level = match.timeline.stage
  const stage = { view, bounds: match.bounds, stage: level, scale, width, height, levelToCanvas, pixelRatio, step }

  if (!art.drawBackground) {
    inLevel(frame, 'the stage', () => art.drawStage?.(frame.ctx, stage))

    return drawSidekicks(frame, sidekicks, 'behindLevel')
  }

  inLevel(frame, 'the background', () => art.drawBackground?.(frame.ctx, stage))

  const areSidekicksWhole = drawSidekicks(frame, sidekicks, 'behindLevel')

  inLevel(frame, 'the stage', () => art.drawStage?.(frame.ctx, stage))

  return areSidekicksWhole
}

// over the level's art and under the players, so the lines never cover them
function drawStageLines(frame: Frame): void {
  const { overlays, match, step, scale } = frame
  const stage = match.timeline.stage

  if (!overlays.stage || !stage) {
    return
  }

  inLevel(frame, 'the collision lines', () => drawCollisions(frame.ctx, stage, step, scale))

  if (stage.blastZones) {
    const zones = stage.blastZones

    inLevel(frame, 'the blast zones', () => drawBlastZones(frame.ctx, zones, scale))
  }
}

// on the level's art, under everyone and everything that casts one
function drawShadows(frame: Frame): void {
  const { ctx, art, match, step, scale } = frame

  if (!art.drawShadow) {
    return
  }

  for (const shadow of shadowsAt(match.timeline, step)) {
    inLevel(frame, 'a shadow', () => art.drawShadow?.(ctx, { ...shadow, scale, step }))
  }
}

function drawObject(frame: Frame, pose: ObjectPose): boolean {
  const { art, match, step, scale } = frame
  const object = match.timeline.objects?.[pose.index]
  const [animationClass, name] = match.timeline.objectAnimations?.[pose.animationIndex] ?? ['', '']

  if (!object || !art.drawObject) {
    return true
  }

  const look = pose.look === '-' ? undefined : lookOf(match.source.objectLooks, Number(pose.look))
  const ownerColor = pose.owner === null ? undefined : match.colors.get(pose.owner)
  const animation = { index: pose.animationIndex, class: animationClass, name, frame: pose.frame }

  const drawing = {
    index: pose.index,
    animation,
    file: object.file,
    className: object.class,
    look,
    matrix: pose.matrix,
    alpha: pose.alpha,
    tint: pose.tint,
    behind: pose.behind,
    owner: pose.owner,
    ownerColor,
    scale,
    step,
  }

  return inLevel(frame, `object ${pose.index}`, () => art.drawObject?.(frame.ctx, drawing))
}

function playerDrawing(frame: Frame, slot: number, pose: PlayerPose, inBubble: boolean): PlayerDrawing | undefined {
  const { match, step, scale } = frame
  const state = playerStateAt(match.timeline, slot, step)
  const [animationClass, name] = match.timeline.animations[pose.animationIndex] ?? ['', '']

  if (!state) {
    return undefined
  }

  return {
    slot,
    color: match.colors.get(slot) ?? '#888888',
    animation: { index: pose.animationIndex, class: animationClass, name, frame: pose.frame },
    look: lookOf(match.source.playerLooks, pose.look),
    facingRight: pose.facingRight,
    weapon: pose.weapon,
    x: pose.x,
    y: pose.y,
    tilt: pose.tilt,
    scale,
    tint: pose.tint,
    state,
    inBubble,
    step,
  }
}

function drawPlayer(frame: Frame, slot: number, pose: PlayerPose, bubble: Bubble | undefined): boolean {
  const drawing = playerDrawing(frame, slot, intoBubble(pose, bubble), bubble !== undefined)

  if (!drawing) {
    return true
  }

  return inLevel(frame, `player ${slot}`, () => frame.art.drawPlayer(frame.ctx, drawing))
}

function bubbleDrawing(frame: Frame, bubble: Bubble): BubbleDrawing {
  const slot = Number(bubble.slot)
  const color = frame.match.colors.get(slot) ?? '#888888'

  return { ...bubble, slot, color, scale: frame.scale }
}

function drawPaths(frame: Frame): void {
  const { overlays, paths, match, step, trailSteps, scale } = frame

  for (const slot of match.slots) {
    const color = match.colors.get(slot) ?? '#888888'
    const stock = overlays.path ? stockAt(paths?.get(slot) ?? [], step) : undefined
    const path = stock ? runsUntil(stock.runs, step) : undefined
    const trail = overlays.trail ? pathBetween(match.timeline, slot, step - trailSteps, step) : undefined

    if (path) {
      inLevel(frame, 'a path', () => drawPath(frame.ctx, path, color, scale))
    }

    if (trail) {
      inLevel(frame, 'a trail', () => drawTrail(frame.ctx, trail, color, scale))
    }
  }
}

// the arrows stay where the player was hit; the stun ring goes with them
function drawLaunches(frame: Frame, poses: Map<number, PlayerPose>): void {
  const { match, step, scale, overlays } = frame

  for (const { launch, progress } of launchesAt(match.timeline, step)) {
    const color = match.colors.get(launch.victim) ?? '#888888'
    const victim = poses.get(launch.victim)
    const hitAt = positionAt(match.timeline, launch.victim, launch.step)

    if (overlays.launches && hitAt) {
      inLevel(frame, 'a launch', () => drawLaunch(frame.ctx, launch, hitAt, color, scale))
    }

    if (overlays.stun && victim) {
      inLevel(frame, 'stun', () => drawStun(frame.ctx, victim, progress, color, scale))
    }
  }
}

// the hitstun the timeline records, for timelines without launches
function drawHitstun(frame: Frame, poses: Map<number, PlayerPose>): void {
  const { match, step, scale } = frame
  const launched = new Set(launchesAt(match.timeline, step).map(({ launch }) => launch.victim))

  for (const [slot, pose] of poses) {
    const isStunned = playerStateAt(match.timeline, slot, step)?.hitstun ?? false

    if (isStunned && !launched.has(slot)) {
      inLevel(frame, 'stun', () => drawStun(frame.ctx, pose, undefined, match.colors.get(slot) ?? '#888888', scale))
    }
  }
}

function posesOf(frame: Frame): Map<number, PlayerPose> {
  const countFrames = frameCounter(frame, 'player')
  const poses = new Map<number, PlayerPose>()

  for (const slot of frame.match.slots) {
    const pose = poseAt(frame.match.timeline, slot, frame.step, countFrames)

    if (pose) {
      poses.set(slot, pose)
    }
  }

  return poses
}

type Players = { poses: Map<number, PlayerPose>; bubbles: Map<string, Bubble> }

function drawItem(frame: Frame, { slot, object }: DrawnItem, { poses, bubbles }: Players): boolean {
  if (object) {
    return drawObject(frame, object)
  }

  const pose = poses.get(slot)

  if (!pose || bubbles.has(String(slot))) {
    return true
  }

  return drawPlayer(frame, slot, pose, undefined)
}

function drawItems(frame: Frame, items: DrawnItem[], players: Players): boolean {
  let isWhole = true

  for (const item of items) {
    isWhole = drawItem(frame, item, players) && isWhole
  }

  return isWhole
}

// over everything, as the game's UI layer is
function drawBubbles(frame: Frame, poses: Map<number, PlayerPose>, bubbles: Map<string, Bubble>): boolean {
  let isWhole = true

  for (const bubble of bubbles.values()) {
    const pose = poses.get(Number(bubble.slot))
    const drawing = bubbleDrawing(frame, bubble)
    const what = `the bubble of player ${drawing.slot}`

    inLevel(frame, what, () => frame.art.drawBubble?.(frame.ctx, drawing))

    if (pose) {
      isWhole = drawPlayer(frame, drawing.slot, pose, bubble) && isWhole
    }

    inLevel(frame, what, () => frame.art.drawBubbleCover?.(frame.ctx, drawing))
  }

  return isWhole
}

// a sidekick brings a knocked out player back from over the stage, where no name waits at its edge
function isComingFromAbove({ match, step, stillToCanvas }: Frame, slot: number, pose: PlayerPose): boolean {
  const isInPlay = playerStateAt(match.timeline, slot, step)?.isInPlay ?? false

  return !isInPlay && pose.y * stillToCanvas[3] + stillToCanvas[5] < 0
}

// over the bubbles, as the game's names are the last thing it draws
function drawPlayerNames(frame: Frame, poses: Map<number, PlayerPose>, bubbles: Map<string, Bubble>): void {
  const { ctx, match, stillToCanvas, shake, pixelRatio } = frame
  const named = [...poses].filter(([slot, pose]) => !isComingFromAbove(frame, slot, pose))

  const players = named.map(([slot, pose]) => {
    const fullName = match.names.get(slot) ?? `P${slot}`
    const bubble = bubbles.get(String(slot))
    // a bubble points at its player by itself
    const arrowColor = frame.hasFullNames && !bubble ? match.colors.get(slot) : undefined

    return { name: frame.hasFullNames ? fullName : shortNameOf(fullName), pose, bubble, arrowColor }
  })

  const fontFamily = frame.fontFamily || 'system-ui, sans-serif'

  drawNames(ctx, players, { levelToCanvas: stillToCanvas, shake, pixelRatio, fontFamily })
}

function drawBoxOverlays(frame: Frame, poses: Map<number, PlayerPose>): void {
  const { overlays, match, step, scale } = frame

  if (overlays.hurtboxes) {
    const capsules = hurtboxesAt(match.timeline, step)

    inLevel(frame, 'hurtboxes', () => drawCapsules(frame.ctx, capsules, HURTBOX_STYLE, scale))
  }

  if (overlays.hitboxes) {
    const parts = hitboxPartsAt(match.source.hitboxes ?? [], step)

    inLevel(frame, 'hitboxes', () => drawHitboxParts(frame.ctx, parts, match.colors, scale))
  }

  drawLaunches(frame, poses)

  // the game's hitstun often outlasts a launch's stun, so with launches the ring follows them alone
  if (overlays.stun && !match.has.launches) {
    drawHitstun(frame, poses)
  }
}

// a player at a step other than the shown one, for the page's overlay, under the transform the page has set
function drawPlayerStill(frame: Frame, slot: number, step: number, options: PlayerStillOptions = {}): boolean {
  const pose = poseAt(frame.match.timeline, slot, step, frameCounter(frame, 'player'))
  const drawing = pose ? playerDrawing({ ...frame, step }, slot, pose, false) : undefined

  if (!drawing) {
    return true
  }

  const { hasTint = true, opacity = 1 } = options
  const shown = hasTint ? drawing : { ...drawing, tint: undefined }

  // art that plays a match without waiting keeps what it drew of each player, and always says they are whole. a
  // player the page draws is a picture of another moment, which goes through that art's path for pictures
  const art = frame.art.forStills ?? frame.art

  const drawOn = (target: CanvasRenderingContext2D) =>
    drawSafely(frame, target, `player ${slot}`, () => art.drawPlayer(target, shown))

  return opacity < 1 ? drawFaded(frame.ctx, opacity, drawOn) : drawOn(frame.ctx)
}

// false while the art of a player the page drew is on its way
function drawOverlay(frame: Frame): boolean {
  const { step, view, scale, levelToCanvas, match } = frame
  let isWhole = true

  const overlayFrame: OverlayFrame = {
    step,
    view,
    scale,
    levelToCanvas,
    match,
    drawPlayer: (slot, atStep, options) => {
      const isPlayerWhole = drawPlayerStill(frame, slot, atStep, options)

      // a match that never waits for its art doesn't wait for the page's players either
      isWhole = isWhole && (isPlayerWhole || frame.art.forStills !== undefined)

      return isPlayerWhole
    },
  }

  inLevel(frame, 'the overlay', () => frame.drawOverlay?.(frame.ctx, overlayFrame))

  return isWhole
}

const noBubbles = new Map<string, Bubble>()

// fuller than the hitbox overlay, which lies over art that shows the move itself
const reachFillAlpha = 0.5

// where each move out at this step can hit, as the game measures it
function drawReach(frame: Frame): void {
  const parts = hitboxPartsAt(frame.match.source.hitboxes ?? [], frame.step)

  const { ctx, match, scale } = frame

  inLevel(frame, 'the reach of a move', () => drawHitboxParts(ctx, parts, match.colors, scale, reachFillAlpha))
}

// for pictures that each cover what is before them: a player in a move over the others, one who was just hit under
// them, the rest between in the game's order, and the objects under or over them all
function actingLast(frame: Frame, items: DrawnItem[]): DrawnItem[] {
  const rankOf = ({ slot, object }: DrawnItem) => {
    if (object) {
      return object.behind ? 0 : 4
    }

    const state = playerStateAt(frame.match.timeline, slot, frame.step)

    if (state?.move) {
      return 3
    }

    return state?.hitstun ? 1 : 2
  }

  return items
    .map((item) => ({ item, rank: rankOf(item) }))
    .sort((one, other) => one.rank - other.rank)
    .map(({ item }) => item)
}

type Layers = { under: DrawnItem[]; among: DrawnItem[]; over: DrawnItem[] }

const isPlayer = ({ slot }: DrawnItem): boolean => slot !== undefined

// the players and the objects as they are drawn over each other, with what is under and over every player apart. only
// the players seen in the level count, unless there are none
function layersOf(frame: Frame, { poses, bubbles }: Players): Layers {
  const { match, step, arePortraits } = frame
  const objects = objectsAt(match.timeline, step, frameCounter(frame, 'object'))
  const everything = drawOrderAt(match.timeline, step, objects)
  const seen = everything.filter(({ slot }) => slot === undefined || (poses.has(slot) && !bubbles.has(String(slot))))
  const inGameOrder = seen.some(isPlayer) ? seen : everything
  const items = arePortraits ? actingLast(frame, inGameOrder) : inGameOrder

  const arePlayers = items.map(isPlayer)
  const first = arePlayers.indexOf(true)

  if (first === -1) {
    return { under: items, among: [], over: [] }
  }

  const afterLast = arePlayers.lastIndexOf(true) + 1

  return { under: items.slice(0, first), among: items.slice(first, afterLast), over: items.slice(afterLast) }
}

// everyone and everything that moves, with what the overlays show of them. false while some of its art is loading
function drawMatch(frame: Frame, sidekicks: SidekickPose[]): boolean {
  const poses = posesOf(frame)
  const bubbles = frame.hasBubbles === false ? noBubbles : bubblesBySlot(frame.match.timeline, frame.view, frame.step)
  const players = { poses, bubbles }
  const { under, among, over } = layersOf(frame, players)

  drawShadows(frame)
  drawPaths(frame)

  const isUnderWhole = drawItems(frame, under, players)

  if (frame.arePortraits && !frame.overlays.hitboxes) {
    drawReach(frame)
  }

  const areCarryingWhole = drawSidekicks(frame, sidekicks, 'underPlayers')
  const isAmongWhole = drawItems(frame, among, players)
  const arePassingWhole = drawSidekicks(frame, sidekicks, 'overPlayers')
  const isOverWhole = drawItems(frame, over, players)

  drawBoxOverlays(frame, poses)

  const areBubblesWhole = drawBubbles(frame, poses, bubbles)

  if (frame.overlays.names) {
    drawPlayerNames(frame, poses, bubbles)
  }

  const areSidekicksWhole = areCarryingWhole && arePassingWhole

  return isUnderWhole && isAmongWhole && isOverWhole && areBubblesWhole && areSidekicksWhole
}

// the game counts a shake in pixels of a screen this wide
const shakeScreenWidth = 1920

function shakeOnCanvas({ isShaking, match, step, width }: FrameInput): Point {
  const shake = isShaking ? shakeAt(match.timeline, step) : undefined
  const pixels = width / shakeScreenWidth

  return shake ? { x: shake.x * pixels, y: shake.y * pixels } : { x: 0, y: 0 }
}

// drawFrame draws the match at a step and says whether every player and object was drawn whole (an adapter returns
// false while its art is still loading)
export function drawFrame(input: FrameInput): boolean {
  const stillToCanvas = viewToCanvas(input.view, input.width, input.height)
  const shake = shakeOnCanvas(input)
  const [a, b, c, d, x, y] = stillToCanvas
  const levelToCanvas: Matrix = [a, b, c, d, x + shake.x, y + shake.y]
  // line widths are set in screen pixels, so they keep their size on a 2x screen
  const frame: Frame = { ...input, levelToCanvas, stillToCanvas, shake, scale: levelToCanvas[0] / input.pixelRatio }

  frame.ctx.setTransform(1, 0, 0, 1, 0, 0)
  frame.ctx.clearRect(0, 0, frame.width, frame.height)

  const sidekicks = sidekicksIn(frame)
  const isStageWhole = drawStage(frame, sidekicks)

  drawStageLines(frame)

  const isMatchWhole = frame.hasPlayers === false || drawMatch(frame, sidekicks)
  const isOverlayWhole = drawOverlay(frame)

  return isStageWhole && isMatchWhole && isOverlayWhole
}

// the players of a match with a stand-in, while its art arrives sheet by sheet. a match that opened with its art waits
// for a sheet that is late, as a video does, and shows no stand-in for it, unless nothing arrives any more: then it
// plays on and never waits again. one the stand-in played first never waits at all: a
// player keeps the stand-in's drawing until their own art can draw them, which then fades in over it once. in both, a
// step whose sheet is still on its way holds the pose the art drew last, so no player turns back
import type { ArtAdapter, PlayerDrawing } from '../art-adapter'
import { fader } from '../draw/faded'
import type { Head } from '../head'
import { prefersStill } from '../motion'
import type { LevelBackdrop } from './level-backdrop'

// what a draw call left on the canvas: the art, nothing yet because it is still on its way, nothing because a sheet
// of it failed, nothing because the art has no drawing for this step, or nothing for the whole match because the
// player has no art
export type Drawn = 'drawn' | 'coming' | 'never' | 'nothing' | 'no-art'

// what draws a player the art can't, and what it hears: of each player it draws for the whole match, of a player
// who has waited for their art long enough to say so (and of the wait being over), of a load that stopped short of
// art that isn't any one player's, and of the players' heads by slot, before any of the art is there
export type ArtStandIn = {
  art: ArtAdapter & { backdrop?: LevelBackdrop }
  onStoodIn?: (slot: number) => void
  onWaitingChange?: (isWaiting: boolean) => void
  onStoppedShort?: () => void
  onHeads?: (heads: Map<number, Head>) => void
}

type DrawArt = (drawing: PlayerDrawing) => Drawn
type Pose = Pick<PlayerDrawing, 'animation' | 'weapon' | 'look'>
type Arrived = { atMs: number; pose: Pose }

const arriveMs = 280
// a match that plays on past a sheet on its way says so only once that takes long. one that stands still for it has to
// say why sooner
const lateMs = { playingOn: 2500, standingStill: 500 }
// how long a match stands still while nothing of its art arrives. one that hasn't shown a whole frame yet can wait
// longer, as nobody is watching a play that stopped
const mostQuietMs = { opening: 12_000, playing: 4000 }
// how long a play stands still at most, whatever else arrives meanwhile
const mostHoldMs = 10_000
// a frame that comes later than this found the page asleep, such as a phone showing another app
const longestBeatMs = 1000
const notHeld = { totalMs: 0, quietMs: 0, seenMs: Number.POSITIVE_INFINITY }

const poseOf = ({ animation, weapon, look }: PlayerDrawing): Pose => ({ animation, weapon, look })

// each draws from the canvas as the viewer handed it over
function drawOne(ctx: CanvasRenderingContext2D, draw: () => Drawn | void): Drawn | void {
  ctx.save()

  const drawn = draw()

  ctx.restore()

  return drawn
}

export type PlayersOver = {
  // false for a player the match waits for
  draw: (ctx: CanvasRenderingContext2D, drawing: PlayerDrawing, drawArt: DrawArt) => boolean
  // whether the stand-in played the match first, which then never waits for art
  hasTakenOver: () => boolean
  // a file of the art has arrived, so what is still missing is on its way
  noteArrival: () => void
  // the stand-in drew the frame that is on the canvas, so the players drawn next fade in over it
  takeOver: () => void
  // a new match starts with every player on the stand-in again
  reset: () => void
}

// redraw asks for the frame again: while a player fades in, so a paused match finishes the fade too, and while the match
// stands still, which ends when it has taken too long
export function playersOver(standIn: ArtStandIn, redraw: () => void): PlayersOver {
  const arrived = new Map<number, Arrived>()
  // the viewer fades a player who respawns through a fader of its own, which this one is drawn into
  const drawFaded = fader()

  // as one picture: a stand-in sets how see-through its own parts are, which a fade through them would lose
  const fadeStandInOut = (ctx: CanvasRenderingContext2D, drawing: PlayerDrawing, atMs: number) => {
    const left = 1 - (performance.now() - atMs) / arriveMs

    if (left <= 0 || prefersStill()) {
      return
    }

    drawFaded(ctx, left * left, (target) => {
      drawOne(target, () => void standIn.art.drawPlayer(target, drawing))

      return true
    })

    redraw()
  }

  // frames are told apart by a player being drawn a second time. a player fades in only over a stand-in that was on
  // the canvas the frame before: one drawn first as a match opens, or after a respawn or a seek, has nothing to
  // fade over
  const drawnThisFrame = new Set<number>()
  const stoodInFrame = new Map<number, number>()
  let frame = 0
  let tookOverFrame = -1

  const hasTakenOver = () => tookOverFrame !== -1
  const isStandInShown = (slot: number) => stoodInFrame.get(slot) === frame - 1 || tookOverFrame === frame

  // since when each player has waited for art that is on its way, and whether anyone has for long
  const waits = new Map<number, { sinceMs: number; seenFrame: number }>()
  let isLate = false
  // a match that begins with a legend still waiting says so at once, with no gap after the first load's own note
  let hasBeenWhole = false

  let hasGivenUp = false
  let holdTimer: ReturnType<typeof setTimeout> | undefined

  const redrawSoon = () => {
    holdTimer ??= setTimeout(() => {
      holdTimer = undefined
      redraw()
    }, lateMs.standingStill)
  }

  // whether the match stands still for a player whose art is on its way
  const holds = (): boolean => {
    const now = performance.now()
    const passedMs = Math.min(Math.max(0, now - hold.seenMs), longestBeatMs)

    hold = { totalMs: hold.totalMs + passedMs, quietMs: hold.quietMs + passedMs, seenMs: now }

    const isTooLong = hasBeenWhole
      ? hold.quietMs >= mostQuietMs.playing || hold.totalMs >= mostHoldMs
      : hold.quietMs >= mostQuietMs.opening

    hasGivenUp = hasGivenUp || isTooLong

    if (hasTakenOver() || hasGivenUp) {
      return false
    }

    redrawSoon()

    return true
  }

  // counted in frames and not in time: a paused match draws one only when some of its art arrives. two of them, as
  // players drawn in another order than the frame before can end two frames between two draws of one player
  const isStillDrawn = (wait: { seenFrame: number }) => frame - wait.seenFrame <= 2

  // how long the match has stood still, in all and since the last file arrived
  let hold = notHeld

  const startDraw = (slot: number) => {
    if (drawnThisFrame.has(slot)) {
      const wasWaited = [...waits.values()].some((wait) => wait.seenFrame === frame)

      hasBeenWhole = hasBeenWhole || !wasWaited
      hold = wasWaited ? hold : notHeld
      drawnThisFrame.clear()
      frame += 1
    }

    drawnThisFrame.add(slot)
  }

  const noteWaiting = (slot: number, isComing: boolean) => {
    const now = performance.now()
    const before = waits.get(slot)

    if (isComing) {
      const sinceMs = before && isStillDrawn(before) ? before.sinceMs : now

      waits.set(slot, { sinceMs, seenFrame: frame })
    } else {
      waits.delete(slot)
    }

    // a player who is no longer drawn, knocked out while they waited, is not waiting for anything
    const patienceMs = hasTakenOver() || hasGivenUp ? lateMs.playingOn : lateMs.standingStill
    const lateAfterMs = hasBeenWhole ? patienceMs : 0

    const isLateNow = [...waits.values()].some((wait) => isStillDrawn(wait) && now - wait.sinceMs >= lateAfterMs)

    if (isLateNow !== isLate) {
      isLate = isLateNow
      standIn.onWaitingChange?.(isLate)
    }
  }

  const draw = (ctx: CanvasRenderingContext2D, drawing: PlayerDrawing, drawArt: DrawArt): boolean => {
    startDraw(drawing.slot)

    const before = arrived.get(drawing.slot)
    const drawn = drawOne(ctx, () => drawArt(drawing))

    noteWaiting(drawing.slot, drawn === 'coming')

    if (drawn === 'drawn') {
      const fadeFromMs = isStandInShown(drawing.slot) ? performance.now() : Number.NEGATIVE_INFINITY
      const now = { atMs: before?.atMs ?? fadeFromMs, pose: poseOf(drawing) }

      arrived.set(drawing.slot, now)
      fadeStandInOut(ctx, drawing, now.atMs)

      return true
    }

    const isWaitedFor = drawn === 'coming' && holds()

    // art that failed is told whatever is drawn in its place, or a legend would slide on in the pose a lost sheet
    // left them in with nothing said and nothing to press
    if (drawn === 'no-art' || drawn === 'never') {
      standIn.onStoodIn?.(drawing.slot)
    }

    if (before && drawOne(ctx, () => drawArt({ ...drawing, ...before.pose })) === 'drawn') {
      fadeStandInOut(ctx, drawing, before.atMs)

      return !isWaitedFor
    }

    if (isWaitedFor) {
      return false
    }

    stoodInFrame.set(drawing.slot, frame)
    standIn.art.drawPlayer(ctx, drawing)

    return true
  }

  const takeOver = () => {
    drawnThisFrame.clear()
    frame += 1
    tookOverFrame = frame
  }

  const reset = () => {
    arrived.clear()
    waits.clear()
    drawnThisFrame.clear()
    stoodInFrame.clear()
    tookOverFrame = -1
    isLate = false
    hasBeenWhole = false
    hasGivenUp = false
    hold = notHeld
    clearTimeout(holdTimer)
    holdTimer = undefined
  }

  const noteArrival = () => {
    hold = { ...hold, quietMs: 0 }
  }

  return { draw, hasTakenOver, noteArrival, takeOver, reset }
}

// a picture of one moment, for the page's own canvas: nothing fades and nothing is remembered. a player whose art is
// still on its way is left out and answers false, so the page draws the picture again
export function drawPlayerStill(
  ctx: CanvasRenderingContext2D,
  standIn: ArtStandIn,
  drawing: PlayerDrawing,
  drawArt: DrawArt,
): boolean {
  const drawn = drawOne(ctx, () => drawArt(drawing))

  if (drawn === 'coming') {
    return false
  }

  if (drawn !== 'drawn') {
    standIn.art.drawPlayer(ctx, drawing)
  }

  return true
}

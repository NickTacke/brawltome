// the players of a match that already plays with a stand-in, while its art arrives sheet by sheet. the match never
// waits: a player keeps the stand-in's drawing until their own art can draw them, which then fades in over it once.
// from there a step whose sheet is still on its way holds the pose the art drew last, so no player turns back
import type { ArtAdapter, PlayerDrawing } from '../art-adapter'
import { fader } from '../draw/faded'
import { prefersStill } from '../motion'
import type { Head } from '../portraits'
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
// a sheet on its way is the usual start of a match. one that still isn't there after this is worth a word
const lateMs = 2500

const poseOf = ({ animation, weapon, look }: PlayerDrawing): Pose => ({ animation, weapon, look })

// each draws from the canvas as the viewer handed it over
function drawOne(ctx: CanvasRenderingContext2D, draw: () => Drawn | void): Drawn | void {
  ctx.save()

  const drawn = draw()

  ctx.restore()

  return drawn
}

export type PlayersOver = {
  draw: (ctx: CanvasRenderingContext2D, drawing: PlayerDrawing, drawArt: DrawArt) => void
  // the stand-in drew the frame that is on the canvas, so the players drawn next fade in over it
  takeOver: () => void
  // a new match starts with every player on the stand-in again
  reset: () => void
}

// onFading asks for the frame again while a player fades in, so a paused match finishes the fade too
export function playersOver(standIn: ArtStandIn, onFading: () => void): PlayersOver {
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

    onFading()
  }

  // frames are told apart by a player being drawn a second time. a player fades in only over a stand-in that was on
  // the canvas the frame before: one drawn first as a match opens, or after a respawn or a seek, has nothing to
  // fade over
  const drawnThisFrame = new Set<number>()
  const stoodInFrame = new Map<number, number>()
  let frame = 0
  let tookOverFrame = -1

  const isStandInShown = (slot: number) => stoodInFrame.get(slot) === frame - 1 || tookOverFrame === frame

  // since when each player has waited for art that is on its way, and whether anyone has for long
  const waits = new Map<number, { sinceMs: number; seenFrame: number }>()
  let isLate = false
  // a match that begins with a legend still waiting says so at once, with no gap after the first load's own note
  let hasBeenWhole = false

  // counted in frames and not in time: a paused match draws one only when some of its art arrives. two of them, as
  // players drawn in another order than the frame before can end two frames between two draws of one player
  const isStillDrawn = (wait: { seenFrame: number }) => frame - wait.seenFrame <= 2

  const startDraw = (slot: number) => {
    if (drawnThisFrame.has(slot)) {
      const wasWaited = [...waits.values()].some((wait) => wait.seenFrame === frame)

      hasBeenWhole = hasBeenWhole || !wasWaited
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
    const lateAfterMs = hasBeenWhole ? lateMs : 0

    const isLateNow = [...waits.values()].some((wait) => isStillDrawn(wait) && now - wait.sinceMs >= lateAfterMs)

    if (isLateNow !== isLate) {
      isLate = isLateNow
      standIn.onWaitingChange?.(isLate)
    }
  }

  const draw = (ctx: CanvasRenderingContext2D, drawing: PlayerDrawing, drawArt: DrawArt) => {
    startDraw(drawing.slot)

    const before = arrived.get(drawing.slot)
    const drawn = drawOne(ctx, () => drawArt(drawing))

    noteWaiting(drawing.slot, drawn === 'coming')

    if (drawn === 'drawn') {
      const fadeFromMs = isStandInShown(drawing.slot) ? performance.now() : Number.NEGATIVE_INFINITY
      const now = { atMs: before?.atMs ?? fadeFromMs, pose: poseOf(drawing) }

      arrived.set(drawing.slot, now)
      fadeStandInOut(ctx, drawing, now.atMs)

      return
    }

    // art that failed is told whatever is drawn in its place, or a legend would slide on in the pose a lost sheet
    // left them in with nothing said and nothing to press
    if (drawn === 'no-art' || drawn === 'never') {
      standIn.onStoodIn?.(drawing.slot)
    }

    if (before && drawOne(ctx, () => drawArt({ ...drawing, ...before.pose })) === 'drawn') {
      fadeStandInOut(ctx, drawing, before.atMs)

      return
    }

    stoodInFrame.set(drawing.slot, frame)
    standIn.art.drawPlayer(ctx, drawing)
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
  }

  return { draw, takeOver, reset }
}

// a picture of one moment, for the page's own canvas: nothing fades and nothing is remembered. false while the
// player's art is still on its way, so the page draws the picture again
export function drawPlayerStill(
  ctx: CanvasRenderingContext2D,
  standIn: ArtStandIn,
  drawing: PlayerDrawing,
  drawArt: DrawArt,
): boolean {
  const drawn = drawOne(ctx, () => drawArt(drawing))

  if (drawn === 'drawn') {
    return true
  }

  standIn.art.drawPlayer(ctx, drawing)

  return drawn !== 'coming'
}

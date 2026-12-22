// the players of a match that already plays with a stand-in, while its art arrives sheet by sheet. the match never
// waits: a player keeps the stand-in's drawing until their own art can draw them, which then fades in over it once.
// from there a step whose sheet is still on its way holds the pose the art drew last, so no player turns back
import type { ArtAdapter, PlayerDrawing } from '../art-adapter'
import { prefersStill } from '../motion'

// what a draw call left on the canvas: the art, nothing yet because it is still on its way, nothing for this step
// because its sheet never came, or nothing for the whole match because the player has no art
export type Drawn = 'drawn' | 'coming' | 'never' | 'no-art'

// what draws a player the art can't, and hears of each player it draws for the whole match
export type ArtStandIn = { art: ArtAdapter; onStoodIn?: (slot: number) => void }

type DrawArt = (drawing: PlayerDrawing) => Drawn
type Pose = Pick<PlayerDrawing, 'animation' | 'weapon' | 'look'>
type Arrived = { atMs: number; pose: Pose }

const arriveMs = 280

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
  // a new match starts with every player on the stand-in again
  reset: () => void
}

// onFading asks for the frame again while a player fades in, so a paused match finishes the fade too
export function playersOver(standIn: ArtStandIn, onFading: () => void): PlayersOver {
  const arrived = new Map<number, Arrived>()

  const fadeStandInOut = (ctx: CanvasRenderingContext2D, drawing: PlayerDrawing, atMs: number) => {
    const left = 1 - (performance.now() - atMs) / arriveMs

    if (left <= 0 || prefersStill()) {
      return
    }

    drawOne(ctx, () => {
      ctx.globalAlpha *= left * left
      standIn.art.drawPlayer(ctx, drawing)
    })

    onFading()
  }

  const draw = (ctx: CanvasRenderingContext2D, drawing: PlayerDrawing, drawArt: DrawArt) => {
    const before = arrived.get(drawing.slot)
    const drawn = drawOne(ctx, () => drawArt(drawing))

    if (drawn === 'drawn') {
      const now = { atMs: before?.atMs ?? performance.now(), pose: poseOf(drawing) }

      arrived.set(drawing.slot, now)
      fadeStandInOut(ctx, drawing, now.atMs)

      return
    }

    if (before && drawOne(ctx, () => drawArt({ ...drawing, ...before.pose })) === 'drawn') {
      fadeStandInOut(ctx, drawing, before.atMs)

      return
    }

    standIn.art.drawPlayer(ctx, drawing)

    if (drawn === 'no-art') {
      standIn.onStoodIn?.(drawing.slot)
    }
  }

  return { draw, reset: () => arrived.clear() }
}

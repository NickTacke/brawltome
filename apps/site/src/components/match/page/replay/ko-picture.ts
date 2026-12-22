import type { OverlayFrame } from '@brawltome/replay-viewer'
import { stepOfTime } from '../../viewer/use-viewer-review'
import { actorColour } from './actor-colour'
import { drawTrail, sizeOf } from './draw-tools'
import { flightView, pathInView, spacedIndexes } from './framing'
import type { KoExit } from './ko-exits'
import type { MatchReplay } from './match-replay'
import type { Point } from './point'
import type { Picture } from './StillPicture'

// a stock's end in one picture: the hit, then the player again and again on their way out, on a trail in the colour
// of who sent them

// a hit shows two steps late, once the target is in the pose it knocks them into
export const impactSteps = 2
const figureSpacing = 330
const mostFigures = 7
const faint = 0.6
// how much of the level a small picture shows, in level units
const smallWidth = 1700

function drawFlight(ctx: CanvasRenderingContext2D, frame: OverlayFrame, exit: KoExit, hitStep: number): void {
  const { ko, path, samples } = exit
  const seen = pathInView(samples, frame.view)
  const trail: Point[] = seen.length < samples.length ? seen : path
  const smallest = Math.max(sizeOf(frame), 0.7)

  drawTrail(ctx, frame.scale, trail, { colour: actorColour(ko.killer), widthPx: 18 * smallest, opacity: 0.9 })

  for (const index of spacedIndexes(seen, figureSpacing, mostFigures).slice(1)) {
    frame.drawPlayer(ko.victim, samples[index]?.step ?? hitStep, { opacity: faint, hasTint: false })
  }

  if (ko.killer !== null) {
    frame.drawPlayer(ko.killer, hitStep, { hasTint: false })
  }

  frame.drawPlayer(ko.victim, hitStep, { hasTint: false })
}

export function koPictureOf({ source }: MatchReplay, exit: KoExit, levelWidth = smallWidth): Picture {
  const hitStep = stepOfTime(source, exit.ko.flightFromMs) + impactSteps

  return (aspectRatio) => ({
    step: hitStep,
    view: flightView(exit.path, levelWidth, aspectRatio),
    showPlayers: false,
    showBubbles: false,
    drawOverlay: (ctx, frame) => drawFlight(ctx, frame, exit, hitStep),
  })
}

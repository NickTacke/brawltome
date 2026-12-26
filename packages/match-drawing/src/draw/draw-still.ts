import type { Rect } from '@brawltome/replay-core'
import { overlaysWith } from '../overlays'
import { drawFrame } from './draw-frame'
import type { FrameInput } from './frame'

// a picture of the match on a canvas of the page's own, which the page has sized
export type StillOptions = {
  step: number
  // the part of the level shown, cut to the canvas's shape around its middle; what the game's camera showed otherwise
  view?: Rect
  // false shows the stage alone, for a drawOverlay that fills it
  showPlayers?: boolean
  // false leaves out the bubbles at the edge for players out of view, and a list of slots leaves out everybody else's
  showBubbles?: boolean | readonly number[]
  drawOverlay?: FrameInput['drawOverlay']
  // true draws over it what the viewer has switched on for the match, and the page's own drawing if that is on
  showOverlays?: boolean
  // true for one frame of something that plays on, such as a clip: a map or portrait that is slow never makes it a
  // picture to draw again, since the next frame is drawn anyway
  isMoving?: boolean
}

// what the viewer draws over the match at the moment
export type ShownOverlays = Pick<
  FrameInput,
  'overlays' | 'paths' | 'trailSteps' | 'sidekicks' | 'isShaking' | 'fontFamily' | 'drawOverlay'
>

type StillSource = Pick<FrameInput, 'match' | 'art' | 'onError'> & { cameraView: Rect; shown?: ShownOverlays }

const nothingShown: ShownOverlays = {
  overlays: overlaysWith({ hud: false }),
  paths: undefined,
  trailSteps: 0,
  drawOverlay: undefined,
}

// the largest part of a view with the given shape, around the view's middle
export function cropTo(view: Rect, aspectRatio: number): Rect {
  const width = Math.min(view.width, view.height * aspectRatio)
  const height = width / aspectRatio

  return { x: view.x + (view.width - width) / 2, y: view.y + (view.height - height) / 2, width, height }
}

// false while some of the art it shows is on its way, so the page draws it again a little later
export function drawStill(canvas: HTMLCanvasElement, source: StillSource, options: StillOptions): boolean {
  const ctx = canvas.getContext('2d')
  const { width, height } = canvas

  if (!ctx || width === 0 || height === 0) {
    return false
  }

  const { match, art, onError, cameraView } = source
  const shown = (options.showOverlays && source.shown) || nothingShown

  return drawFrame({
    ...shown,
    match,
    art,
    onError,
    ctx,
    width,
    height,
    step: options.step,
    view: cropTo(options.view ?? cameraView, width / height),
    pixelRatio: canvas.clientWidth > 0 ? width / canvas.clientWidth : 1,
    hasPlayers: options.showPlayers,
    hasBubbles: options.showBubbles !== false,
    bubbleSlots: typeof options.showBubbles === 'object' ? options.showBubbles : undefined,
    drawOverlay: options.drawOverlay ?? shown.drawOverlay,
  })
}

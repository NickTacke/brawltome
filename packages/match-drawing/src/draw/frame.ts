// what a frame of the match is drawn from, and the draw calls that ask its art for something
import type { Matrix, Rect, ReplayLook, SidekickTrack } from '@brawltome/replay-core'
import type { ViewerArt } from '../art-adapter'
import { toError } from '../errors'
import type { Match, StockPath } from '../match'
import type { Overlays } from '../overlays'
import type { Point } from './draw-overlays'

// what a partner's own overlay gets after everything else is drawn; the canvas is in level units
// scale is screen (CSS) pixels per level unit; levelToCanvas maps level units to the canvas's device pixels
export type OverlayFrame = {
  step: number
  view: Rect
  scale: number
  levelToCanvas: Matrix
  match: Match
  // draws a player where they were at any step, in the match's own art; false while that art is still on its way
  drawPlayer: (slot: number, step: number, options?: PlayerStillOptions) => boolean
}

export type PlayerStillOptions = {
  // false leaves out the colour the game flashes over a player who was just hit
  hasTint?: boolean
  // 0 to 1. the player is faded as one, so no joints show through
  opacity?: number
}

export type FrameInput = {
  ctx: CanvasRenderingContext2D
  match: Match
  art: ViewerArt
  step: number
  view: Rect
  // the canvas in device pixels, and device pixels per CSS pixel
  width: number
  height: number
  pixelRatio: number
  overlays: Overlays
  // the names over players in full, as the game shows them while Tab is held
  hasFullNames?: boolean
  // moves the level as the game's screen shake does, over a backdrop that stays
  isShaking?: boolean
  // the players' sidekicks, when they are shown
  sidekicks?: SidekickTrack
  // false leaves the players and the objects out, for a page that draws its own over the stage
  hasPlayers?: boolean
  // false draws nobody for a player out of view, instead of the bubble at the edge
  hasBubbles?: boolean
  // the only players who get one. everybody out of view does without it
  bubbleSlots?: readonly number[]
  // the players are drawn as portraits, which can't show a move: its reach is drawn under them, and whoever acts
  // lies on top where two share a spot
  arePortraits?: boolean
  trailSteps: number
  paths: Map<number, StockPath[]> | undefined
  drawOverlay: ((ctx: CanvasRenderingContext2D, frame: OverlayFrame) => void) | undefined
  // a draw call that threw; the rest of the frame is still drawn
  onError: (error: Error) => void
  // the page's font, for the names over players
  fontFamily?: string
}

export type Frame = FrameInput & {
  levelToCanvas: Matrix
  // the same without the screen shake, which is in device pixels
  stillToCanvas: Matrix
  shake: Point
  scale: number
}

// a draw call leaves the canvas as it found it. one that throws skips only itself and counts as drawn, so a broken
// adapter never holds the clock
export function drawSafely(
  frame: Frame,
  target: CanvasRenderingContext2D,
  what: string,
  draw: () => boolean | void,
): boolean {
  target.save()

  try {
    return draw() !== false
  } catch (error) {
    frame.onError(toError(error, `draw ${what}`))

    return true
  } finally {
    target.restore()
  }
}

// a draw call that starts in level units
export function inLevel(frame: Frame, what: string, draw: () => boolean | void): boolean {
  return drawSafely(frame, frame.ctx, what, () => {
    frame.ctx.setTransform(...frame.levelToCanvas)

    return draw()
  })
}

export function lookOf(looks: ReplayLook[] | undefined, index: number | undefined) {
  const look = index === undefined ? undefined : looks?.[index]

  return look && index !== undefined ? { index, look } : undefined
}

export function frameCounter(frame: Frame, kind: 'player' | 'object') {
  const { art, match } = frame
  const names = kind === 'player' ? match.timeline.animations : (match.timeline.objectAnimations ?? [])

  if (!art.frameCount) {
    return undefined
  }

  // an index the timeline has no name for plays on, as a missing animation does
  return (index: number) => {
    const named = names[index]

    if (!named) {
      return Infinity
    }

    return art.frameCount?.({ class: named[0], name: named[1] }, kind) ?? Infinity
  }
}

import type {
  AnimationName,
  LaunchTilt,
  Matrix,
  PlayerState,
  Rect,
  ReplayLook,
  ReplayTimelineInput,
  Shadow,
  SidekickPose,
  StageGeometry,
  Tint,
} from '@brawltome/replay-core'

// an animation as the game names it, and the frame of it to show
export type AnimationFrame = AnimationName & {
  // index into the timeline's `animations` (players) or `objectAnimations` (objects)
  index: number
  // 0-based frame of the animation
  frame: number
}

export type PlayerDrawing = {
  slot: number
  // the player's colour: the page's `playerColors` for the slot, else the viewer's by side or slot
  color: string
  animation: AnimationFrame
  // the skin, colours and weapon skin, from the timeline's `playerLooks`, when it records them
  look: { index: number; look: ReplayLook } | undefined
  facingRight: boolean
  // the held weapon or item by its game name: Sword, Hammer, Pistol, RocketLance, Spear, Katar, Axe, Bow, Fists,
  // Scythe, Cannon, Orb, Greatsword, Boots, Chakram; Unarmed for none
  weapon: string
  // the player's feet, in level units (y down)
  x: number
  y: number
  // set while a hard hit sends them flying: the game then draws their art turned by `angle` (radians, clockwise) about
  // an origin `x, y` from the feet
  tilt: LaunchTilt | undefined
  // screen (CSS) pixels per level unit, on any pixel ratio: `ctx.lineWidth = 2 / scale` is a 2 px line
  scale: number
  // the colour the game draws over the player's art: each channel times `multiply` (0 to 1) plus `add` (0 to 255)
  tint: Tint | undefined
  // damage, stocks, status, move, buttons held and the rest
  state: PlayerState
  // drawn inside an off-screen bubble instead of where they are
  inBubble: boolean
  step: number
}

// the shadow of a player or an item on the ground: a flat ellipse from its left end to its right one, along the ground
export type ShadowDrawing = Shadow & {
  // screen (CSS) pixels per level unit
  scale: number
  step: number
}

export type ObjectDrawing = {
  // index into the timeline's `objects`
  index: number
  animation: AnimationFrame
  // the SWF file and animation class the object comes from
  file: string
  className: string
  look: { index: number; look: ReplayLook } | undefined
  // takes the object's own units to level units; the canvas is already in level units, so ctx.transform(...matrix)
  matrix: Matrix
  alpha: number
  // the level's colour the game draws over a companion, as `tint` on a player
  tint: Tint | undefined
  // drawn under every player
  behind: boolean
  owner: number | null
  ownerColor: string | undefined
  scale: number
  step: number
}

// the sidekick that carries a player back in
export type SidekickDrawing = {
  // the player it carries, and their colour
  slot: number
  color: string
  // what it does, and for how many steps it has: a `passing` one flies across the stage and leaves a trail
  state: SidekickPose['state']
  stepsInState: number
  animation: AnimationFrame
  // the SWF file and animation class it comes from
  file: string
  className: string
  look: { index: number; look: ReplayLook } | undefined
  // takes its own units to level units, as an object's does
  matrix: Matrix
  // the level's colour over one that waits or comes
  tint: Tint | undefined
  scale: number
  step: number
}

export type StageDrawing = {
  // the part of the level on screen, and the level's camera bounds
  view: Rect
  bounds: Rect
  // the level's collision lines and blast zones, from the timeline
  stage: StageGeometry | undefined
  scale: number
  // the canvas in device pixels, the matrix from level units to them and device pixels per CSS pixel, to draw in
  // screen space
  width: number
  height: number
  levelToCanvas: Matrix
  pixelRatio: number
  // the step shown, for a level with platforms that move; fractional between two
  step: number
}

export type BubbleDrawing = {
  slot: number
  color: string
  // the bubble's middle and radius, in level units
  x: number
  y: number
  radius: number
  // the side of the screen the player left by, in degrees clockwise from right
  angle: number
  alpha: number
  scale: number
}

// what a partner writes to draw a match with their own art. every draw call gets a canvas already in level units
// (1 = one level unit, y down), saved before and restored after, so a call can change any state it likes
export interface ArtAdapter {
  // loads what the art needs for this timeline. the viewer shows its first frame once this resolves; a rejection is
  // passed to onError and playback goes on. abort when the signal does
  preload?(timeline: ReplayTimelineInput, signal: AbortSignal): Promise<void>
  // how many frames an animation has, so a frame past its end holds on the last, as the game does
  frameCount?(animation: AnimationName, kind: 'player' | 'object'): number | undefined
  // the background alone, for art that can draw it without the level: a sidekick that waits then flies between the two
  drawBackground?(ctx: CanvasRenderingContext2D, stage: StageDrawing): void
  // the level and its platforms, with the background when there is no drawBackground, under everything else
  drawStage?(ctx: CanvasRenderingContext2D, stage: StageDrawing): void
  // one player. return false while its art isn't loaded yet: the viewer holds the clock for up to 3 s and draws again
  drawPlayer(ctx: CanvasRenderingContext2D, player: PlayerDrawing): boolean | void
  // the shadows on the ground, drawn over the stage and under everything that casts one. left out, there are none
  drawShadow?(ctx: CanvasRenderingContext2D, shadow: ShadowDrawing): void
  // one game object: projectiles, thrown weapons, items, pets and effects. left out, objects aren't drawn
  drawObject?(ctx: CanvasRenderingContext2D, object: ObjectDrawing): boolean | void
  // the sidekick of a player, when the page shows them. return false as drawPlayer does. left out, there are none
  drawSidekick?(ctx: CanvasRenderingContext2D, sidekick: SidekickDrawing): boolean | void
  // the circle at the screen's edge for a player out of view, drawn before the player is drawn inside it
  drawBubble?(ctx: CanvasRenderingContext2D, bubble: BubbleDrawing): void
  // drawn over the player inside the bubble, for art that frames them as the game's own bubble does
  drawBubbleCover?(ctx: CanvasRenderingContext2D, bubble: BubbleDrawing): void
  // for art that loads while it plays: call redraw when more has arrived, and the viewer draws the frame again, also
  // while paused. return a function that stops the calls
  subscribe?(redraw: () => void): () => void
}

// what the viewer's own art adds for itself
export interface ViewerArt extends ArtAdapter {
  // the same art for a picture of one moment on the page's own canvas: it says when art is still on its way, where
  // the art of a match that plays never does
  forStills?: ArtAdapter
  // whether the level is drawn; until then the viewer keeps the map's picture under the canvas
  hasStage?(): boolean
  // told before its first frame when a stand-in drew the frame that is on the canvas, so its players fade in over it
  takeOver?(): void
  // whether pictures the match started without are still on their way: a picture of a moment is then drawn again
  arePicturesComing?(): boolean
}

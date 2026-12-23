// the name over each player, as the game's own option shows it: part of the level, so it grows and shrinks with the
// camera, but never too small to read. sizes are the game's, measured on its replays in level units
import type { Bubble, Matrix, PlayerPose } from '@brawltome/replay-core'
import type { Point } from './draw-overlays'

const LETTERS = {
  // capitals of about 33
  font: 47,
  spacing: 2,
  // half of the edge lies under the letters
  edge: 5,
  // the letters' height with their edge, for names that would cover each other
  height: 38,
  // from a player's feet to the foot of the letters
  overFeet: 216,
  overBubble: 10,
  fill: '#ecfefe',
  edgeColor: '#20707f',
}

// the arrow from a full name to its player, down from the foot of the letters
const ARROW = { top: 21, halfWidth: 27, tip: 39, edge: 6, edgeColor: '#000000' }

// on a phone the level is so small that its letters would be, in CSS pixels
const smallestFontPx = 11
const smallestEdgePx = 2

type NameInput = {
  ctx: CanvasRenderingContext2D
  name: string
  // the middle of the letters' foot, in canvas device pixels
  x: number
  y: number
  // device pixels for a level unit of the letters
  scale: number
  pixelRatio: number
  fontFamily: string
  arrowColor?: string
}

export function nameScaleOf(levelToCanvas: Matrix, pixelRatio: number): number {
  return Math.max(levelToCanvas[0], (smallestFontPx * pixelRatio) / LETTERS.font)
}

// a name's box in device pixels: centred on x, its bottom line at y
export type NameBox = { x: number; y: number; width: number }

function nameHeightOf(scale: number): number {
  return LETTERS.height * scale
}

function setFont(ctx: CanvasRenderingContext2D, fontFamily: string): void {
  ctx.font = `700 ${LETTERS.font}px ${fontFamily}`
  ctx.letterSpacing = `${LETTERS.spacing}px`
}

// how wide a name draws, in device pixels
function nameWidthOf({ ctx, name, fontFamily, scale }: Omit<NameInput, 'x' | 'y' | 'pixelRatio'>): number {
  ctx.save()
  setFont(ctx, fontFamily)

  const { width } = ctx.measureText(name)

  ctx.restore()

  return (width + LETTERS.edge) * scale
}

function overlaps(left: NameBox, right: NameBox, height: number): boolean {
  const isApartSideways = Math.abs(left.x - right.x) >= (left.width + right.width) / 2
  const isApartUpright = Math.abs(left.y - right.y) >= height

  return !isApartSideways && !isApartUpright
}

// where a name that would cover another goes: above it, or below it when above runs off the top
function clearOf(box: NameBox, covered: NameBox, height: number, gap: number): number {
  const above = covered.y - height - gap

  return above - height >= 0 ? above : Math.max(box.y, covered.y + height + gap)
}

// stackNames moves a name that would cover another out of its way, the lower one staying put, so players standing
// together still read. the names come back in the order given
export function stackNames(boxes: NameBox[], height: number, gap: number): NameBox[] {
  const lowestFirst = [...boxes.entries()].sort(([, left], [, right]) => right.y - left.y)
  const placed: NameBox[] = []
  const result = [...boxes]

  for (const [index, original] of lowestFirst) {
    const box = { ...original }

    // bounded, so names with no room left stop where they are instead of moving forever
    for (let moves = 0; moves <= placed.length; moves++) {
      const covered = placed.find((other) => overlaps(box, other, height))

      if (!covered) {
        break
      }

      box.y = clearOf(box, covered, height, gap)
    }

    placed.push(box)
    result[index] = box
  }

  return result
}

function drawArrow(ctx: CanvasRenderingContext2D, color: string): void {
  ctx.beginPath()
  ctx.moveTo(-ARROW.halfWidth, ARROW.top)
  ctx.lineTo(ARROW.halfWidth, ARROW.top)
  ctx.lineTo(0, ARROW.tip)
  ctx.closePath()
  ctx.lineJoin = 'miter'
  ctx.lineWidth = ARROW.edge
  ctx.strokeStyle = ARROW.edgeColor
  ctx.stroke()
  ctx.fillStyle = color
  ctx.fill()
}

// drawName draws one name, centred over its point, with its bottom line there
function drawName({ ctx, name, x, y, scale, pixelRatio, fontFamily, arrowColor }: NameInput): void {
  ctx.save()
  ctx.setTransform(scale, 0, 0, scale, x, y)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'alphabetic'
  ctx.lineJoin = 'round'
  ctx.lineWidth = Math.max(LETTERS.edge, (smallestEdgePx * pixelRatio) / scale)
  setFont(ctx, fontFamily)
  ctx.strokeStyle = LETTERS.edgeColor
  ctx.strokeText(name, 0, 0)
  ctx.fillStyle = LETTERS.fill
  ctx.fillText(name, 0, 0)

  if (arrowColor) {
    drawArrow(ctx, arrowColor)
  }

  ctx.restore()
}

type NamePlace = { levelToCanvas: Matrix; scale: number }

// where a player's name sits, in device pixels: over their head, or over their bubble when they're off screen. a bubble
// at the top edge has no room over it, so the name goes under it. none runs off the top until a shake
// moves it
export function namePointOf(pose: PlayerPose, bubble: Bubble | undefined, { levelToCanvas, scale }: NamePlace) {
  const [scaleX, , , scaleY, offsetX, offsetY] = levelToCanvas
  const height = nameHeightOf(scale)
  const x = (bubble ? bubble.x : pose.x) * scaleX + offsetX
  const foot = bubble ? bubble.y - bubble.radius - LETTERS.overBubble : pose.y - LETTERS.overFeet
  const y = foot * scaleY + offsetY

  if (y >= height) {
    return { x, y }
  }

  if (bubble) {
    return { x, y: (bubble.y + bubble.radius + LETTERS.overBubble) * scaleY + offsetY + height }
  }

  return { x, y: height }
}

// between stacked names, in CSS pixels
const gapPx = 2

// a player to name: where they are, and the bubble that holds them while they're off screen
export type NamedPlayer = {
  name: string
  pose: PlayerPose
  bubble: Bubble | undefined
  // for a name with an arrow down to its player
  arrowColor?: string
}

type NamesInput = {
  levelToCanvas: Matrix
  // how far a screen shake moves them, in canvas device pixels. they are placed without it, or a name near an edge
  // would jump to its other side and back
  shake: Point
  pixelRatio: number
  fontFamily: string
}

// drawNames draws the name over each of the players, none of them over another
export function drawNames(ctx: CanvasRenderingContext2D, players: NamedPlayer[], input: NamesInput): void {
  const { levelToCanvas, shake, pixelRatio, fontFamily } = input
  const scale = nameScaleOf(levelToCanvas, pixelRatio)

  const boxes = players.map(({ name, pose, bubble }) => ({
    ...namePointOf(pose, bubble, { levelToCanvas, scale }),
    width: nameWidthOf({ ctx, name, fontFamily, scale }),
  }))

  const arrowRoom = players.some(({ arrowColor }) => arrowColor) ? ARROW.tip * scale : 0
  const stacked = stackNames(boxes, nameHeightOf(scale) + arrowRoom, gapPx * pixelRatio)

  for (const [index, { x, y }] of stacked.entries()) {
    const { name = '', arrowColor } = players[index] ?? {}

    drawName({ ctx, name, x: x + shake.x, y: y + shake.y, scale, pixelRatio, fontFamily, arrowColor })
  }
}

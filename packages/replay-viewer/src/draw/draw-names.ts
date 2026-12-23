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
export type NameBox = { x: number; y: number; width: number; isUnderBubble?: boolean }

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

type Stack = { placed: NameBox[]; height: number; gap: number }

// a name moved up (-1) or down (1) until it covers none of those placed, and the ones it had to pass
function movedClear(name: NameBox, way: -1 | 1, { placed, height, gap }: Stack): { box: NameBox; passed: NameBox[] } {
  const box = { ...name }
  const passed: NameBox[] = []

  // it only moves one way, so it passes each of them once at most
  while (passed.length < placed.length) {
    const covered = placed.find((other) => overlaps(box, other, height))

    if (!covered) {
      break
    }

    passed.push(covered)
    box.y = covered.y + way * (height + gap)
  }

  return { box, passed }
}

// a name makes way upwards, off its player. one under a bubble goes down, off the bubble, but not past the name of a
// player in the level: over their head it would read as theirs
function clearOf(name: NameBox, stack: Stack): NameBox {
  const below = name.isUnderBubble ? movedClear(name, 1, stack) : undefined

  if (below?.passed.every((other) => other.isUnderBubble)) {
    return below.box
  }

  return movedClear(name, -1, stack).box
}

// stackNames moves a name that would cover another out of its way, the lower one staying put, so players standing
// together still read. the names come back in the order given
export function stackNames(boxes: NameBox[], height: number, gap: number): NameBox[] {
  const lowestFirst = [...boxes.entries()].sort(([, left], [, right]) => right.y - left.y)
  const placed: NameBox[] = []
  const result = [...boxes]

  for (const [index, name] of lowestFirst) {
    const box = clearOf(name, { placed, height, gap })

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

// where a player's name sits, in device pixels: over their head, leaving the picture with them as the game's does, or
// over their bubble when they're off screen. a bubble at the top edge has no room over it, so the name goes under it
export function namePointOf(
  pose: PlayerPose,
  bubble: Bubble | undefined,
  { levelToCanvas, scale }: NamePlace,
): Omit<NameBox, 'width'> {
  const [scaleX, , , scaleY, offsetX, offsetY] = levelToCanvas

  if (!bubble) {
    return { x: pose.x * scaleX + offsetX, y: (pose.y - LETTERS.overFeet) * scaleY + offsetY }
  }

  const height = nameHeightOf(scale)
  const x = bubble.x * scaleX + offsetX
  const over = (bubble.y - bubble.radius - LETTERS.overBubble) * scaleY + offsetY
  const under = (bubble.y + bubble.radius + LETTERS.overBubble) * scaleY + offsetY + height
  const isUnderBubble = over < height

  return { x, y: isUnderBubble ? under : over, isUnderBubble }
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

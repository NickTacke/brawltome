// the name over each player, as the game's own option shows it: part of the level, so it grows and shrinks with the
// camera, but never too small to read. sizes are the game's, measured on its replays in level units
import type { Bubble, Matrix, PlayerPose } from '@brawltome/replay-core'

const TAG = {
  // capitals of about 33
  font: 47,
  spacing: 2,
  // half of the edge lies under the letters
  edge: 5,
  // the letters' height with their edge, for tags that would cover each other
  height: 38,
  // from a player's feet to the foot of the letters
  overFeet: 216,
  overBubble: 10,
  fill: '#ecfefe',
  edgeColor: '#20707f',
}

// on a phone the level is so small that its letters would be, in CSS pixels
const smallestFontPx = 11
const smallestEdgePx = 2

export type TagInput = {
  ctx: CanvasRenderingContext2D
  name: string
  // the middle of the letters' foot, in canvas device pixels
  x: number
  y: number
  // device pixels for a level unit of the tag
  scale: number
  pixelRatio: number
  fontFamily: string
}

export function tagScaleOf(levelToCanvas: Matrix, pixelRatio: number): number {
  return Math.max(levelToCanvas[0], (smallestFontPx * pixelRatio) / TAG.font)
}

// a tag's box in device pixels: centred on x, its bottom line at y
export type TagBox = { x: number; y: number; width: number }

export function tagHeightOf(scale: number): number {
  return TAG.height * scale
}

function setFont(ctx: CanvasRenderingContext2D, fontFamily: string): void {
  ctx.font = `700 ${TAG.font}px ${fontFamily}`
  ctx.letterSpacing = `${TAG.spacing}px`
}

// how wide a tag draws, in device pixels
export function tagWidthOf({ ctx, name, fontFamily, scale }: Omit<TagInput, 'x' | 'y' | 'pixelRatio'>): number {
  ctx.save()
  setFont(ctx, fontFamily)

  const { width } = ctx.measureText(name)

  ctx.restore()

  return (width + TAG.edge) * scale
}

function overlaps(left: TagBox, right: TagBox, height: number): boolean {
  const isApartSideways = Math.abs(left.x - right.x) >= (left.width + right.width) / 2
  const isApartUpright = Math.abs(left.y - right.y) >= height

  return !isApartSideways && !isApartUpright
}

// where a tag that would cover another goes: above it, or below it when above runs off the top
function clearOf(box: TagBox, covered: TagBox, height: number, gap: number): number {
  const above = covered.y - height - gap

  return above - height >= 0 ? above : Math.max(box.y, covered.y + height + gap)
}

// stackTags moves a tag that would cover another out of its way, the lower one staying put, so players standing
// together still read. the tags come back in the order given
export function stackTags(boxes: TagBox[], height: number, gap: number): TagBox[] {
  const lowestFirst = [...boxes.entries()].sort(([, left], [, right]) => right.y - left.y)
  const placed: TagBox[] = []
  const result = [...boxes]

  for (const [index, original] of lowestFirst) {
    const box = { ...original }

    // bounded, so tags with no room left stop where they are instead of moving forever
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

// drawTag draws one tag, centred over its point, with its bottom line there
export function drawTag({ ctx, name, x, y, scale, pixelRatio, fontFamily }: TagInput): void {
  ctx.save()
  ctx.setTransform(scale, 0, 0, scale, x, y)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'alphabetic'
  ctx.lineJoin = 'round'
  ctx.lineWidth = Math.max(TAG.edge, (smallestEdgePx * pixelRatio) / scale)
  setFont(ctx, fontFamily)
  ctx.strokeStyle = TAG.edgeColor
  ctx.strokeText(name, 0, 0)
  ctx.fillStyle = TAG.fill
  ctx.fillText(name, 0, 0)
  ctx.restore()
}

type TagPlace = { levelToCanvas: Matrix; scale: number }

// where a player's tag sits, in device pixels: over their head, or over their bubble when they're off screen. a bubble
// at the top edge has no room over it, so the tag goes under it, and a tag never runs off the top
export function tagPointOf(pose: PlayerPose, bubble: Bubble | undefined, { levelToCanvas, scale }: TagPlace) {
  const [scaleX, , , scaleY, offsetX, offsetY] = levelToCanvas
  const height = tagHeightOf(scale)
  const x = (bubble ? bubble.x : pose.x) * scaleX + offsetX
  const foot = bubble ? bubble.y - bubble.radius - TAG.overBubble : pose.y - TAG.overFeet
  const y = foot * scaleY + offsetY

  if (y >= height) {
    return { x, y }
  }

  if (bubble) {
    return { x, y: (bubble.y + bubble.radius + TAG.overBubble) * scaleY + offsetY + height }
  }

  return { x, y: height }
}

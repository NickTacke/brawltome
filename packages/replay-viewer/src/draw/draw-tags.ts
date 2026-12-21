// the damage tag over each player: their name, damage in the game's colours and stocks left as pips in their own
// colour, the one place that colour shows, so it never clashes with the damage. drawn in screen pixels so it keeps
// its size however far the camera zooms out
import type { Bubble, Matrix, PlayerPose, PlayerState } from '@brawltome/replay-core'

export type TagInput = {
  ctx: CanvasRenderingContext2D
  name: string
  color: string
  state: PlayerState
  // the point the tag sits over, in canvas device pixels
  x: number
  y: number
  pixelRatio: number
  fontFamily: string
  // 1 on a stage 1280 px wide or more, shrinking with the stage to 0.62 on a phone, so tags never crowd a small stage
  size: number
}

// tags at full size from a stage this wide, in CSS pixels, and in proportion to the stage down to a tablet's
const fullSizeWidthPx = 1280
const tabletWidthPx = 960
// 0.62 on a stage 360 px wide or less: the name about 8 px and the damage 11 px, still legible
const smallestSize = 0.62
const smallestSizeWidthPx = 360
// how tall a legend stands mid-attack, in level units, so the tag clears their head and weapon
const legendHeight = 215
const gapPx = 10
const nameSizePx = 13
const damageSizePx = 18
const pipSizePx = 6
const pipGapPx = 3
const damageToPipsPx = 6
// from the tag's top to its bottom line: the name over the damage
const tagHeightPx = nameSizePx + damageSizePx + 2
const nameColor = 'rgba(255, 255, 255, 0.9)'
const outline = 'rgba(8, 9, 11, 0.9)'

// the game's damage colours: white, through yellow and orange, to a dark red past 200
const damageStops: Array<[number, [number, number, number]]> = [
  [0, [255, 255, 255]],
  [50, [255, 226, 122]],
  [100, [255, 157, 58]],
  [150, [240, 72, 56]],
  [200, [178, 24, 42]],
]

// below a tablet's width the tags shrink faster than the stage, so a phone keeps room around the legends
export function tagSizeFor(stageWidthPx: number): number {
  if (stageWidthPx >= tabletWidthPx) {
    return Math.min(1, stageWidthPx / fullSizeWidthPx)
  }

  const tabletSize = tabletWidthPx / fullSizeWidthPx
  const along = Math.max(0, (stageWidthPx - smallestSizeWidthPx) / (tabletWidthPx - smallestSizeWidthPx))

  return smallestSize + (tabletSize - smallestSize) * along
}

export function damageColor(damage: number): string {
  const upper = damageStops.findIndex(([at]) => damage < at)

  if (upper === -1) {
    return rgb(damageStops.at(-1)?.[1] ?? [255, 255, 255])
  }

  const [toAt, to] = damageStops[upper] ?? damageStops[0]
  const [fromAt, from] = damageStops[upper - 1] ?? damageStops[0]
  const progress = toAt === fromAt ? 1 : (damage - fromAt) / (toAt - fromAt)
  const mixed = from.map((channel, index) => Math.round(channel + ((to[index] ?? channel) - channel) * progress))

  return rgb([mixed[0] ?? 255, mixed[1] ?? 255, mixed[2] ?? 255])
}

function rgb([red, green, blue]: [number, number, number]): string {
  return `rgb(${red}, ${green}, ${blue})`
}

type Text = { text: string; x: number; y: number; color: string; outlinePx: number }

function outlinedText(ctx: CanvasRenderingContext2D, { text, x, y, color, outlinePx }: Text): void {
  ctx.lineWidth = outlinePx
  ctx.strokeText(text, x, y)
  ctx.fillStyle = color
  ctx.fillText(text, x, y)
}

function drawPips(ctx: CanvasRenderingContext2D, stocks: number, left: number, middle: number, color: string): void {
  const radius = pipSizePx / 2

  for (let index = 0; index < stocks; index++) {
    const x = left + radius + index * (pipSizePx + pipGapPx)

    ctx.beginPath()
    ctx.arc(x, middle, radius + 1, 0, Math.PI * 2)
    ctx.fillStyle = outline
    ctx.fill()
    ctx.beginPath()
    ctx.arc(x, middle, radius, 0, Math.PI * 2)
    ctx.fillStyle = color
    ctx.fill()
  }
}

// a tag's box in device pixels: centred on x, its bottom line at y
export type TagBox = { x: number; y: number; width: number }

export function tagHeightOf(pixelRatio: number, size: number): number {
  return tagHeightPx * pixelRatio * size
}

// how wide a tag draws, in device pixels: the wider of the name and the damage with its pips
export function tagWidthOf(input: Omit<TagInput, 'x' | 'y' | 'color'>): number {
  const { ctx, state, fontFamily } = input
  const pipsWidth = state.stocks > 0 ? state.stocks * (pipSizePx + pipGapPx) - pipGapPx + damageToPipsPx : 0

  ctx.save()
  ctx.font = `700 ${damageSizePx}px ${fontFamily}`

  const damageWidth = ctx.measureText(String(Math.round(state.damage))).width + pipsWidth

  ctx.font = `600 ${nameSizePx}px ${fontFamily}`

  const nameWidth = ctx.measureText(input.name).width

  ctx.restore()

  return Math.max(damageWidth, nameWidth) * input.pixelRatio * input.size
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
export function drawTag(input: TagInput): void {
  const { ctx, state, color } = input
  const damage = String(Math.round(state.damage))
  const pipsWidth = state.stocks > 0 ? state.stocks * (pipSizePx + pipGapPx) - pipGapPx + damageToPipsPx : 0

  const x = input.x / input.pixelRatio / input.size
  const bottom = input.y / input.pixelRatio / input.size

  ctx.save()
  ctx.setTransform(input.pixelRatio * input.size, 0, 0, input.pixelRatio * input.size, 0, 0)
  ctx.textAlign = 'left'
  ctx.textBaseline = 'alphabetic'
  ctx.lineJoin = 'round'
  ctx.strokeStyle = outline

  ctx.font = `700 ${damageSizePx}px ${input.fontFamily}`

  const damageWidth = ctx.measureText(damage).width
  const damageLeft = x - (damageWidth + pipsWidth) / 2

  outlinedText(ctx, { text: damage, x: damageLeft, y: bottom, color: damageColor(state.damage), outlinePx: 3 })
  drawPips(ctx, state.stocks, damageLeft + damageWidth + damageToPipsPx, bottom - damageSizePx * 0.35, color)

  ctx.font = `600 ${nameSizePx}px ${input.fontFamily}`
  ctx.textAlign = 'center'
  outlinedText(ctx, { text: input.name, x, y: bottom - damageSizePx - 1, color: nameColor, outlinePx: 2 })
  ctx.restore()
}

type TagPlace = { levelToCanvas: Matrix; pixelRatio: number; size: number }

// where a player's tag sits, in device pixels: over their head, or over their bubble when they're off screen. a bubble
// at the top edge has no room over it, so the tag goes under it, and a tag never runs off the top
export function tagPointOf(pose: PlayerPose, bubble: Bubble | undefined, place: TagPlace) {
  const [scaleX, , , scaleY, offsetX, offsetY] = place.levelToCanvas
  const gap = gapPx * place.pixelRatio * place.size
  const height = tagHeightPx * place.pixelRatio * place.size
  const levelX = bubble ? bubble.x : pose.x
  const levelTop = bubble ? bubble.y - bubble.radius : pose.y - legendHeight
  const x = levelX * scaleX + offsetX
  const over = levelTop * scaleY + offsetY - gap

  if (over >= height) {
    return { x, y: over }
  }

  if (bubble) {
    return { x, y: (bubble.y + bubble.radius) * scaleY + offsetY + gap + height }
  }

  return { x, y: height }
}

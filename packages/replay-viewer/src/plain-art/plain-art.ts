import type { Tint } from '@brawltome/replay-core'
import type { ArtAdapter, BubbleDrawing, ObjectDrawing, PlayerDrawing, StageDrawing } from '../art-adapter'
import { drawWeapon, weaponOfObject } from './weapons'

export type PlainArtOptions = {
  // the canvas behind the level
  background?: string
  // lines every 200 level units, so movement reads while the camera follows
  grid?: boolean
  gridColor?: string
  // platforms and blast zones, once the level is known
  stageColor?: string
  weaponColor?: string
  // effects, projectiles and pets as small marks; weapons and crates are always drawn
  effects?: boolean
}

const defaults: Required<PlainArtOptions> = {
  background: '#17191d',
  grid: true,
  gridColor: 'rgba(255, 255, 255, 0.06)',
  stageColor: '#8b9099',
  weaponColor: '#d5d8de',
  effects: false,
}

const gridStep = 200

// a legend stands 160 level units tall; the parts below are measured up from the feet
const figure = { hipY: -52, shoulderY: -118, headY: -142, headRadius: 22, halfWidth: 22, handX: 26, handY: -88 }

function parseHex(color: string): [number, number, number] | undefined {
  const match = /^#([0-9a-f]{6})$/i.exec(color)

  if (!match) {
    return undefined
  }

  const value = Number.parseInt(match[1], 16)

  return [(value >> 16) & 255, (value >> 8) & 255, value & 255]
}

// the game's tint over a plain colour: each channel times the multiplier plus the offset
export function tinted(color: string, tint: Tint | undefined): string {
  const channels = tint && parseHex(color)

  if (!tint || !channels) {
    return color
  }

  const mixed = channels.map((channel, i) => Math.min(255, Math.round(channel * tint.multiply[i] + tint.add[i])))

  return `rgb(${mixed[0]}, ${mixed[1]}, ${mixed[2]})`
}

function drawGrid(ctx: CanvasRenderingContext2D, stage: StageDrawing, color: string) {
  const { view, scale } = stage
  const left = Math.floor(view.x / gridStep) * gridStep
  const top = Math.floor(view.y / gridStep) * gridStep

  ctx.strokeStyle = color
  ctx.lineWidth = 1 / scale
  ctx.beginPath()

  for (let x = left; x <= view.x + view.width; x += gridStep) {
    ctx.moveTo(x, view.y)
    ctx.lineTo(x, view.y + view.height)
  }

  for (let y = top; y <= view.y + view.height; y += gridStep) {
    ctx.moveTo(view.x, y)
    ctx.lineTo(view.x + view.width, y)
  }

  ctx.stroke()
}

function drawLevel(ctx: CanvasRenderingContext2D, stage: StageDrawing, color: string) {
  const geometry = stage.stage

  if (!geometry) {
    return
  }

  ctx.strokeStyle = color

  if (geometry.blastZones) {
    const zones = geometry.blastZones

    ctx.lineWidth = 1 / stage.scale
    ctx.setLineDash([8 / stage.scale, 8 / stage.scale])
    ctx.strokeRect(zones.x, zones.y, zones.width, zones.height)
    ctx.setLineDash([])
  }

  for (const platform of geometry.platforms ?? []) {
    ctx.lineWidth = (platform.isSoft ? 2 : 4) / stage.scale
    ctx.beginPath()
    ctx.moveTo(platform.fromX, platform.fromY)
    ctx.lineTo(platform.toX, platform.toY)
    ctx.stroke()
  }
}

function drawLegs(ctx: CanvasRenderingContext2D, inAir: boolean) {
  const footY = inAir ? -16 : 0
  const footX = inAir ? 18 : 14

  ctx.lineWidth = 12
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(-8, figure.hipY)
  ctx.lineTo(-footX, footY)
  ctx.moveTo(8, figure.hipY)
  ctx.lineTo(footX, footY)
  ctx.stroke()
}

function drawBody(ctx: CanvasRenderingContext2D) {
  const height = figure.hipY - figure.shoulderY

  ctx.beginPath()
  ctx.roundRect(-figure.halfWidth, figure.shoulderY, figure.halfWidth * 2, height, 14)
  ctx.fill()
  ctx.beginPath()
  ctx.arc(0, figure.headY, figure.headRadius, 0, Math.PI * 2)
  ctx.fill()
}

// the eye shows which way they face, even unarmed
function drawEye(ctx: CanvasRenderingContext2D, background: string) {
  ctx.fillStyle = background
  ctx.beginPath()
  ctx.arc(10, figure.headY - 3, 5, 0, Math.PI * 2)
  ctx.fill()
}

function drawFigure(ctx: CanvasRenderingContext2D, player: PlayerDrawing, options: Required<PlainArtOptions>) {
  const color = tinted(player.color, player.tint)

  ctx.translate(player.x, player.y)
  ctx.scale(player.facingRight ? 1 : -1, 1)
  ctx.strokeStyle = color
  ctx.fillStyle = color
  drawLegs(ctx, player.state.inAir)
  drawBody(ctx)
  drawEye(ctx, options.background)
  ctx.translate(figure.handX, figure.handY)
  ctx.fillStyle = options.weaponColor
  ctx.strokeStyle = options.weaponColor
  ctx.lineCap = 'round'
  drawWeapon(ctx, player.weapon)
}

function drawPlainObject(ctx: CanvasRenderingContext2D, object: ObjectDrawing, options: Required<PlainArtOptions>) {
  const weapon = weaponOfObject(object.className)

  ctx.globalAlpha *= object.alpha
  ctx.transform(...object.matrix)

  if (weapon === 'Crate') {
    ctx.strokeStyle = options.weaponColor
    ctx.lineWidth = 6
    ctx.strokeRect(-30, -30, 60, 60)

    return
  }

  if (weapon) {
    ctx.fillStyle = options.weaponColor
    ctx.strokeStyle = options.weaponColor
    ctx.lineCap = 'round'
    drawWeapon(ctx, weapon)

    return
  }

  if (options.effects) {
    ctx.fillStyle = object.ownerColor ?? options.weaponColor
    ctx.globalAlpha *= 0.35
    ctx.fillRect(-6, -6, 12, 12)
  }
}

function drawPlainBubble(ctx: CanvasRenderingContext2D, bubble: BubbleDrawing, background: string) {
  const radians = (bubble.angle * Math.PI) / 180
  const tipX = bubble.x + Math.cos(radians) * (bubble.radius + 40)
  const tipY = bubble.y + Math.sin(radians) * (bubble.radius + 40)

  ctx.globalAlpha *= bubble.alpha
  ctx.fillStyle = background
  ctx.strokeStyle = bubble.color
  ctx.lineWidth = 2 / bubble.scale
  ctx.beginPath()
  ctx.arc(bubble.x, bubble.y, bubble.radius, 0, Math.PI * 2)
  ctx.fill()
  ctx.stroke()
  ctx.fillStyle = bubble.color
  ctx.beginPath()
  ctx.moveTo(tipX, tipY)
  ctx.lineTo(bubble.x + Math.cos(radians - 0.3) * bubble.radius, bubble.y + Math.sin(radians - 0.3) * bubble.radius)
  ctx.lineTo(bubble.x + Math.cos(radians + 0.3) * bubble.radius, bubble.y + Math.sin(radians + 0.3) * bubble.radius)
  ctx.fill()
}

// plainArt draws players as plain figures in their slot's colour, facing their way and holding their weapon, and
// weapons and crates lying around. it needs no game art
export function plainArt(options: PlainArtOptions = {}): ArtAdapter {
  const settings = { ...defaults, ...options }

  return {
    drawStage(ctx, stage) {
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.fillStyle = settings.background
      ctx.fillRect(0, 0, stage.width, stage.height)
      ctx.setTransform(...stage.levelToCanvas)

      if (settings.grid) {
        drawGrid(ctx, stage, settings.gridColor)
      }

      drawLevel(ctx, stage, settings.stageColor)
    },
    drawPlayer: (ctx, player) => drawFigure(ctx, player, settings),
    drawObject: (ctx, object) => drawPlainObject(ctx, object, settings),
    drawBubble: (ctx, bubble) => drawPlainBubble(ctx, bubble, settings.background),
  }
}

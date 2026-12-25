// a player's portrait with their name over it, one em wide with its top left corner at the canvas's origin, as
// ui/Portrait.tsx shows it
import { shortNameOf } from '@brawltome/match-drawing'
import type { PortraitPicture } from '../portraits'
import { drawLabel } from './draw-label'
import type { LoadedPicture, LoadedPictures } from './pictures'
import { firstLoaded } from './pictures'

export type Face = {
  name: string
  color: string
  wanted: PortraitPicture[]
  pictures: LoadedPictures
  em: number
  fontFamily: string
}

function drawDisc(ctx: CanvasRenderingContext2D, color: string, em: number): void {
  ctx.beginPath()
  ctx.arc(em / 2, em / 2, em / 2, 0, Math.PI * 2)
  ctx.fillStyle = `color-mix(in srgb, ${color} 45%, #17191d)`
  ctx.fill()

  ctx.beginPath()
  ctx.arc(em / 2, em / 2, em * 0.475, 0, Math.PI * 2)
  ctx.lineWidth = em * 0.05
  ctx.strokeStyle = color
  ctx.stroke()
}

export function drawPicture(ctx: CanvasRenderingContext2D, { image, place }: LoadedPicture, em: number): void {
  // a head stands out over its disc
  if (place) {
    ctx.drawImage(image, place.x * em, place.y * em, place.width * em, place.height * em)

    return
  }

  const side = Math.min(image.width, image.height)

  ctx.save()
  ctx.beginPath()
  ctx.arc(em / 2, em / 2, em * 0.45, 0, Math.PI * 2)
  ctx.clip()
  ctx.drawImage(image, (image.width - side) / 2, 0, side, side, 0, 0, em, em)
  ctx.restore()
}

export function drawFace(ctx: CanvasRenderingContext2D, face: Face, draw: typeof drawPicture = drawPicture): void {
  const { em } = face
  const shown = firstLoaded(face.wanted, face.pictures)

  drawDisc(ctx, face.color, em)

  if (shown) {
    draw(ctx, shown, em)
  }

  drawLabel(ctx, face.fontFamily, {
    copy: shortNameOf(face.name),
    x: em / 2,
    y: em * -0.07,
    sizePx: em * 0.27,
    color: '#ecfefe',
    align: 'center',
    baseline: 'bottom',
    outline: '#20707f',
    outlineEm: 0.2,
    font: '700',
  })
}

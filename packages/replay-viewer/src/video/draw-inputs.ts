// the inputs overlay on a video's canvas, as ui/InputDisplay.tsx shows it over the stage's bottom edge, a third larger
// since a video is mostly watched small
import type { Match } from '@brawltome/match-drawing'
import { heldButtonsAt } from '../held-buttons'

type InputsDrawing = { match: Match; step: number; fontFamily: string }

const textPx = 17
const panel = { gap: 8, edge: 10, height: 62, padding: 11, radius: 5 }
const key = { height: 24, padding: 7, gap: 4 }

function fillRounded(ctx: CanvasRenderingContext2D, color: string, box: [number, number, number, number]): void {
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.roundRect(...box, panel.radius)
  ctx.fill()
}

function drawKeys(ctx: CanvasRenderingContext2D, labels: string[], bottom: number): void {
  let left = 0

  for (const label of labels) {
    const width = ctx.measureText(label).width + key.padding * 2

    fillRounded(ctx, 'rgba(255, 255, 255, 0.18)', [left, bottom - key.height, width, key.height])
    ctx.fillStyle = '#e8e9ec'
    ctx.fillText(label, left + key.padding, bottom - key.height / 2)
    left += width + key.gap
  }
}

export function drawInputs(ctx: CanvasRenderingContext2D, { match, step, fontFamily }: InputsDrawing): void {
  const { width, height } = ctx.canvas
  const count = match.teamOrder.length
  const panelWidth = (width - panel.edge * 2 - panel.gap * (count - 1)) / count
  const top = height - panel.edge - panel.height

  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'

  match.teamOrder.forEach((slot, index) => {
    const { move, labels } = heldButtonsAt(match, slot, step)
    const name = match.names.get(slot) ?? ''

    ctx.save()
    ctx.translate(panel.edge + index * (panelWidth + panel.gap), top)
    fillRounded(ctx, 'rgba(15, 16, 18, 0.78)', [0, 0, panelWidth, panel.height])
    ctx.clip()
    ctx.translate(panel.padding, 0)
    ctx.font = `600 ${textPx}px ${fontFamily}`
    ctx.fillStyle = match.colors.get(slot) ?? '#888888'
    ctx.fillText(name, 0, 17)

    const moveLeft = ctx.measureText(name).width + 10

    ctx.font = `500 ${textPx}px ${fontFamily}`
    ctx.fillStyle = '#e8e9ec'
    ctx.fillText(move, moveLeft, 17)
    ctx.font = `500 ${textPx - 2}px ${fontFamily}`
    drawKeys(ctx, labels, panel.height - 6)
    ctx.restore()
  })

  ctx.restore()
}

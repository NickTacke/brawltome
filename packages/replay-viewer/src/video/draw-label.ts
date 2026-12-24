// outlined text on a video's canvas, as the viewer's HUD has it in ui/styles.ts

export type Label = {
  copy: string
  x: number
  y: number
  sizePx: number
  color: string
  align: CanvasTextAlign
  baseline: CanvasTextBaseline
  outline?: string
  outlineEm?: number
  // the style and weight before the size
  font?: string
}

export const darkEdge = 'rgba(8, 9, 11, 0.9)'

export function drawLabel(ctx: CanvasRenderingContext2D, fontFamily: string, label: Label): void {
  ctx.font = `${label.font ?? 'italic 800'} ${label.sizePx}px ${fontFamily}`
  ctx.textAlign = label.align
  ctx.textBaseline = label.baseline
  ctx.lineJoin = 'round'
  ctx.lineWidth = label.sizePx * (label.outlineEm ?? 0.22)
  ctx.strokeStyle = label.outline ?? darkEdge
  ctx.strokeText(label.copy, label.x, label.y)
  ctx.fillStyle = label.color
  ctx.fillText(label.copy, label.x, label.y)
}

// what is drawn faint goes onto a canvas of its own first and is faded as one picture, or the pieces it is made of
// would show through each other

let layer: CanvasRenderingContext2D | null = null

function layerLike(canvas: HTMLCanvasElement): CanvasRenderingContext2D | null {
  layer ??= document.createElement('canvas').getContext('2d')

  if (!layer) {
    return null
  }

  // setting the size also clears it
  layer.canvas.width = canvas.width
  layer.canvas.height = canvas.height

  return layer
}

// drawFaded draws through draw at an opacity, under the transform in force, and passes on what it returned
export function drawFaded(
  ctx: CanvasRenderingContext2D,
  opacity: number,
  draw: (target: CanvasRenderingContext2D) => boolean,
): boolean {
  const target = layerLike(ctx.canvas)

  if (!target) {
    return draw(ctx)
  }

  const { a, b, c, d, e, f } = ctx.getTransform()

  target.setTransform(a, b, c, d, e, f)

  const isWhole = draw(target)

  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha *= opacity
  ctx.drawImage(target.canvas, 0, 0)
  ctx.restore()

  return isWhole
}

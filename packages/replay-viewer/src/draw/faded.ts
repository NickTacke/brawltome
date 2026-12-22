// what is drawn faint goes onto a canvas of its own first and is faded as one picture, or the pieces it is made of
// would show through each other

type Draw = (target: CanvasRenderingContext2D) => boolean

export type Fader = (ctx: CanvasRenderingContext2D, opacity: number, draw: Draw) => boolean

// a fader keeps one canvas for what it fades. one that fades inside another's drawing needs its own, or it would
// clear the picture it is drawn into
export function fader(): Fader {
  let layer: CanvasRenderingContext2D | null = null

  const layerLike = (canvas: HTMLCanvasElement): CanvasRenderingContext2D | null => {
    layer ??= document.createElement('canvas').getContext('2d')

    if (!layer) {
      return null
    }

    // setting the size also clears it
    layer.canvas.width = canvas.width
    layer.canvas.height = canvas.height

    return layer
  }

  return (ctx, opacity, draw) => {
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
}

// drawFaded draws through draw at an opacity, under the transform in force, and passes on what it returned
export const drawFaded: Fader = fader()

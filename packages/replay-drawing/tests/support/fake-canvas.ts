type Matrix = [number, number, number, number, number, number]

// one drawImage call: the image, the destination box it was given, and the transform and the opacity in force at the
// time
export type Drawn = { image: unknown; box: number[]; transform: Matrix; alpha: number }

export type Written = { text: string; x: number; y: number; color: string }

// a fillText() or strokeText() call: its colour, font and line width, and the transform in force at the time
export type Lettering = {
  kind: 'fill' | 'stroke'
  text: string
  color: string
  font: string
  lineWidth: number
  transform: Matrix
}

// a roundRect() or strokeRect() call: its box, and the fill or stroke colour that drew it
export type Outlined = { kind: 'roundRect' | 'strokeRect'; box: number[]; color: string }

// a fill() or stroke() call: the colour it used and how see-through it was
export type Painted = { color: string; alpha: number }

// an ellipse() call: its middle on the canvas, and its radii as given
export type Ellipse = { x: number; y: number; radiusX: number; radiusY: number }

type Counter = {
  depth: number
  moves: Array<[number, number]>
  lines: Array<[number, number]>
  arcs: Array<[number, number]>
  ellipses: Ellipse[]
  transform: Matrix
  stack: Array<{ transform: Matrix; alpha: unknown }>
  images: Drawn[]
  texts: Written[]
  letterings: Lettering[]
  rects: Outlined[]
  fills: Painted[]
  strokes: Painted[]
}

const counters = new WeakMap<CanvasRenderingContext2D, Counter>()

const IDENTITY: Matrix = [1, 0, 0, 1, 0, 0]

// after applying `then`, as the canvas composes a transform onto the one it already has
function composed(current: Matrix, then: Matrix): Matrix {
  const [a, b, c, d, e, f] = current
  const [g, h, i, j, k, l] = then

  return [a * g + c * h, b * g + d * h, a * i + c * j, b * i + d * j, a * k + c * l + e, b * k + d * l + f]
}

// a 2d context that draws nothing: it counts save() against restore(), keeps where each line started and went and
// each arc's middle, and carries the transform the way a real canvas does, so a test can read back where a drawing
// landed
export function fakeContext(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const counter: Counter = {
    depth: 0,
    moves: [],
    lines: [],
    arcs: [],
    ellipses: [],
    transform: IDENTITY,
    stack: [],
    images: [],
    texts: [],
    letterings: [],
    rects: [],
    fills: [],
    strokes: [],
  }

  const state: Record<string | symbol, unknown> = {
    canvas,
    save: () => {
      counter.depth++
      counter.stack.push({ transform: counter.transform, alpha: state.globalAlpha })
    },
    restore: () => {
      counter.depth--

      const saved = counter.stack.pop()

      // without a save to go back to, a canvas stays as it is
      if (saved) {
        counter.transform = saved.transform
        state.globalAlpha = saved.alpha
      }
    },
    moveTo: (x: number, y: number) => {
      counter.moves.push([x, y])
    },
    lineTo: (x: number, y: number) => {
      counter.lines.push([x, y])
    },
    arc: (x: number, y: number) => {
      counter.arcs.push([x, y])
    },
    ellipse: (x: number, y: number, radiusX: number, radiusY: number) => {
      const [, , , , middleX, middleY] = composed(counter.transform, [1, 0, 0, 1, x, y])

      counter.ellipses.push({ x: middleX, y: middleY, radiusX, radiusY })
    },
    setTransform: (...matrix: Matrix) => {
      counter.transform = matrix
    },
    getTransform: () => {
      const [a, b, c, d, e, f] = counter.transform

      return { a, b, c, d, e, f }
    },
    transform: (...matrix: Matrix) => {
      counter.transform = composed(counter.transform, matrix)
    },
    translate: (x: number, y: number) => {
      counter.transform = composed(counter.transform, [1, 0, 0, 1, x, y])
    },
    scale: (x: number, y: number) => {
      counter.transform = composed(counter.transform, [x, 0, 0, y, 0, 0])
    },
    rotate: (radians: number) => {
      const cos = Math.cos(radians)
      const sin = Math.sin(radians)

      counter.transform = composed(counter.transform, [cos, sin, -sin, cos, 0, 0])
    },
    drawImage: (image: unknown, ...box: number[]) => {
      counter.images.push({ image, box, transform: counter.transform, alpha: Number(state.globalAlpha ?? 1) })
    },
    // every letter 6 px wide, so text has a width to centre by
    measureText: (text: string) => ({ width: text.length * 6 }),
    roundRect: (...box: number[]) => {
      counter.rects.push({ kind: 'roundRect', box, color: String(state.fillStyle ?? state.strokeStyle) })
    },
    strokeRect: (...box: number[]) => {
      counter.rects.push({ kind: 'strokeRect', box, color: String(state.strokeStyle) })
    },
    fill: () => {
      counter.fills.push({ color: String(state.fillStyle), alpha: Number(state.globalAlpha ?? 1) })
    },
    stroke: () => {
      counter.strokes.push({ color: String(state.strokeStyle), alpha: Number(state.globalAlpha ?? 1) })
    },
    fillText: (text: string, x: number, y: number) => {
      counter.texts.push({ text, x, y, color: String(state.fillStyle) })
      counter.letterings.push(letteringOf('fill', text))
    },
    strokeText: (text: string) => {
      counter.letterings.push(letteringOf('stroke', text))
    },
  }

  const letteringOf = (kind: Lettering['kind'], text: string): Lettering => ({
    kind,
    text,
    color: String(kind === 'fill' ? state.fillStyle : state.strokeStyle),
    font: String(state.font),
    lineWidth: Number(state.lineWidth),
    transform: counter.transform,
  })

  const noop = () => undefined

  const ctx = new Proxy(state, {
    get: (target, property) => (property in target ? target[property] : noop),
    set: (target, property, value) => {
      target[property] = value

      return true
    },
  }) as unknown as CanvasRenderingContext2D

  counters.set(ctx, counter)

  return ctx
}

// how many save() calls are still waiting for their restore()
export function saveDepthOf(ctx: CanvasRenderingContext2D): number {
  return counters.get(ctx)?.depth ?? 0
}

// the points moveTo() was called with, in order
export function movesOf(ctx: CanvasRenderingContext2D): Array<[number, number]> {
  return counters.get(ctx)?.moves ?? []
}

// the points lineTo() was called with, in order
export function linesOf(ctx: CanvasRenderingContext2D): Array<[number, number]> {
  return counters.get(ctx)?.lines ?? []
}

// the middles arc() was called with, in order
export function arcsOf(ctx: CanvasRenderingContext2D): Array<[number, number]> {
  return counters.get(ctx)?.arcs ?? []
}

// every ellipse() call, in order
export function ellipsesOf(ctx: CanvasRenderingContext2D): Ellipse[] {
  return counters.get(ctx)?.ellipses ?? []
}

// every drawImage() call, in order
export function imagesOf(ctx: CanvasRenderingContext2D): Drawn[] {
  return counters.get(ctx)?.images ?? []
}

// the destination box of a drawImage call, whichever of its three forms was used
function boxOf(box: number[]): { x: number; y: number; width: number; height: number } {
  const [x = 0, y = 0, width = 0, height = 0] = box.length >= 8 ? box.slice(4, 8) : box.slice(0, 4)

  return { x, y, width, height }
}

// where a point of an image lands, by the drawing's own units: (0, 0) is its top left corner, (1, 1) the far one
export function cornerOf(drawn: Drawn, alongX: number, alongY: number): [number, number] {
  const box = boxOf(drawn.box)
  const [a, b, c, d, e, f] = drawn.transform
  const x = box.x + alongX * box.width
  const y = box.y + alongY * box.height

  return [a * x + c * y + e, b * x + d * y + f]
}

// every fillText() call, in order, with the fill it was drawn in
export function textsOf(ctx: CanvasRenderingContext2D): Written[] {
  return counters.get(ctx)?.texts ?? []
}

// every fillText() and strokeText() call, in order, with how it was lettered
export function letteringsOf(ctx: CanvasRenderingContext2D): Lettering[] {
  return counters.get(ctx)?.letterings ?? []
}

// every roundRect() and strokeRect() call, in order
export function rectsOf(ctx: CanvasRenderingContext2D): Outlined[] {
  return counters.get(ctx)?.rects ?? []
}

// every fill() call, in order
export function fillsOf(ctx: CanvasRenderingContext2D): Painted[] {
  return counters.get(ctx)?.fills ?? []
}

// every stroke() call, in order
export function strokesOf(ctx: CanvasRenderingContext2D): Painted[] {
  return counters.get(ctx)?.strokes ?? []
}

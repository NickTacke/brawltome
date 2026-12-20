type Matrix = [number, number, number, number, number, number]

type Counter = {
  depth: number
  moves: Array<[number, number]>
  arcs: Array<[number, number]>
  transform: Matrix
}

const counters = new WeakMap<CanvasRenderingContext2D, Counter>()

// a 2d context that draws nothing, counts save() against restore(), keeps where each line and arc started, and holds
// the transform an adapter reads back with getTransform()
export function fakeContext(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const counter: Counter = { depth: 0, moves: [], arcs: [], transform: [1, 0, 0, 1, 0, 0] }

  const state: Record<string | symbol, unknown> = {
    canvas,
    save: () => {
      counter.depth++
    },
    restore: () => {
      counter.depth--
    },
    moveTo: (x: number, y: number) => {
      counter.moves.push([x, y])
    },
    arc: (x: number, y: number) => {
      counter.arcs.push([x, y])
    },
    setTransform: (...matrix: Matrix) => {
      counter.transform = matrix
    },
    getTransform: () => {
      const [a, b, c, d, e, f] = counter.transform

      return { a, b, c, d, e, f }
    },
  }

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

// the middles arc() was called with, in order
export function arcsOf(ctx: CanvasRenderingContext2D): Array<[number, number]> {
  return counters.get(ctx)?.arcs ?? []
}

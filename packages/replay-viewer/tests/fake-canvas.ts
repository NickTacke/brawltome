const saveDepths = new WeakMap<CanvasRenderingContext2D, { depth: number }>()

// a 2d context that draws nothing and counts save() against restore(), for code that only needs the calls to succeed
export function fakeContext(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const counter = { depth: 0 }

  const state: Record<string | symbol, unknown> = {
    canvas,
    save: () => {
      counter.depth++
    },
    restore: () => {
      counter.depth--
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

  saveDepths.set(ctx, counter)

  return ctx
}

// how many save() calls are still waiting for their restore()
export function saveDepthOf(ctx: CanvasRenderingContext2D): number {
  return saveDepths.get(ctx)?.depth ?? 0
}

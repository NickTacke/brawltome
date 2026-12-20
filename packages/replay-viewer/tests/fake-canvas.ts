// a 2d context that records nothing and draws nothing, for code that only needs the calls to succeed
export function fakeContext(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const state: Record<string | symbol, unknown> = { canvas }
  const noop = () => undefined

  return new Proxy(state, {
    get: (target, property) => (property in target ? target[property] : noop),
    set: (target, property, value) => {
      target[property] = value

      return true
    },
  }) as unknown as CanvasRenderingContext2D
}

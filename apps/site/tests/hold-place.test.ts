import { afterEach, describe, expect, spyOn, test } from 'bun:test'
import { holdPlace, isPushedUp } from '../src/components/match/page/player/hold-place'

const windowBefore = Object.getOwnPropertyDescriptor(globalThis, 'window')

afterEach(() => {
  if (windowBefore) {
    Object.defineProperty(globalThis, 'window', windowBefore)
  } else {
    Reflect.deleteProperty(globalThis, 'window')
  }
})

// how far the page was scrolled for a line that a change moved from one place in the window to another
function scrolledFor(topBefore: number, topAfter: number): unknown[] {
  const scroller = { scrollBy: (_to: ScrollToOptions) => {} }
  const scrolled = spyOn(scroller, 'scrollBy')
  let top = topBefore

  Object.defineProperty(globalThis, 'window', { configurable: true, value: scroller })

  holdPlace(
    () => top,
    () => {
      top = topAfter
    },
  )

  return scrolled.mock.calls.map(([to]) => to.top)
}

describe('holding a line in its place', () => {
  test('scrolls the page as far as the change moved it', () => {
    expect(scrolledFor(422, 110)).toEqual([-312])
    expect(scrolledFor(110, 422)).toEqual([312])
  })

  test('leaves the page alone when it did not move', () => {
    expect(scrolledFor(422, 422)).toEqual([])
  })
})

describe('telling whether the board pushes its lines up', () => {
  function pushedAt(top: number): boolean {
    const styleBefore = globalThis.getComputedStyle

    globalThis.getComputedStyle = () => ({ top: '64px' }) as CSSStyleDeclaration

    try {
      return isPushedUp({ getBoundingClientRect: () => ({ top }) } as HTMLElement)
    } finally {
      globalThis.getComputedStyle = styleBefore
    }
  }

  test('only once they stand higher than where they stick', () => {
    expect(pushedAt(300)).toBe(false)
    expect(pushedAt(64)).toBe(false)
    expect(pushedAt(-40)).toBe(true)
  })
})

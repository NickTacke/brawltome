import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, spyOn, test } from 'bun:test'
import { GlobalRegistrator } from '@happy-dom/global-registrator'
import { act } from 'react'
import type { Root } from 'react-dom/client'
import { createRoot } from 'react-dom/client'
import { logoFrameAt } from '../src/components/logo/logo-frame'
import { MovingLogo } from '../src/components/logo/MovingLogo'

let root: Root
let container: HTMLElement
let frames: FrameRequestCallback[] = []
let isWatched = false
let nowMs = 0
let seen: (isOnScreen: boolean) => void = () => {}

class FakeIntersectionObserver {
  constructor(report: IntersectionObserverCallback) {
    seen = (isIntersecting) =>
      report([{ isIntersecting } as IntersectionObserverEntry], this as unknown as IntersectionObserver)
  }

  observe(): void {
    isWatched = true
  }

  disconnect(): void {
    isWatched = false
  }
}

function fireNow(): string | null | undefined {
  return container.querySelector('[data-logo="fire"]')?.getAttribute('d')
}

function passSeconds(count: number): void {
  for (let i = 0; i < count * 10; i++) {
    const [next] = frames.splice(0)

    nowMs += 100
    next?.(nowMs)
  }
}

function preferStill(isStill: boolean) {
  return spyOn(window, 'matchMedia').mockReturnValue({ matches: isStill } as MediaQueryList)
}

beforeAll(() => {
  GlobalRegistrator.register()

  Object.assign(globalThis, {
    IS_REACT_ACT_ENVIRONMENT: true,
    IntersectionObserver: FakeIntersectionObserver,
    requestAnimationFrame: (frame: FrameRequestCallback) => frames.push(frame),
    cancelAnimationFrame: () => {
      frames = []
    },
  })
})

afterAll(async () => {
  await GlobalRegistrator.unregister()
})

beforeEach(() => {
  frames = []
  nowMs = performance.now()
  seen = () => {}

  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})

afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
})

describe('the logo on Home', () => {
  test('moves while it is on screen, and rests when it is not', async () => {
    using _ = preferStill(false)

    await act(async () => root.render(<MovingLogo className="" />))

    const atRest = fireNow()

    expect(frames).toHaveLength(0)
    seen(true)
    passSeconds(3)

    const moved = fireNow()

    expect(moved).not.toBe(atRest)

    expect(container.querySelector('[data-logo="book"]')?.getAttribute('transform')).toMatch(
      /^translate\(0 -?[1-9]|^translate\(0 -?0\.[1-9]/,
    )

    seen(false)
    passSeconds(3)
    expect(fireNow()).toBe(moved)
  })

  test('goes on where it was after a while without frames', async () => {
    using _ = preferStill(false)

    await act(async () => root.render(<MovingLogo className="" />))
    seen(true)
    frames.splice(0)[0]?.(performance.now() + 60_000)
    expect(fireNow()).toBe(logoFrameAt(0.1).fire)
  })

  test('rests behind the search', async () => {
    using _ = preferStill(false)

    await act(async () => root.render(<MovingLogo className="" />))
    seen(true)

    const atRest = fireNow()

    document.body.dataset.searching = 'true'
    passSeconds(3)
    expect(fireNow()).toBe(atRest)
    delete document.body.dataset.searching
    passSeconds(3)
    expect(fireNow()).not.toBe(atRest)
  })

  test('stops when the visitor leaves the page', async () => {
    using _ = preferStill(false)

    await act(async () => root.render(<MovingLogo className="" />))
    seen(true)
    expect(frames).toHaveLength(1)
    await act(async () => root.render(null))
    expect(frames).toHaveLength(0)
    expect(isWatched).toBe(false)
  })

  test('stays still for who asked for less motion', async () => {
    using _ = preferStill(true)

    await act(async () => root.render(<MovingLogo className="" />))

    const atRest = fireNow()

    seen(true)
    passSeconds(3)
    expect(atRest).toStartWith('M')
    expect(fireNow()).toBe(atRest)
  })
})

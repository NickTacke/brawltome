import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, spyOn, test } from 'bun:test'
import { GlobalRegistrator } from '@happy-dom/global-registrator'
import { act } from 'react'
import type { Root } from 'react-dom/client'
import { createRoot } from 'react-dom/client'
import { MovingLogo } from '../src/components/logo/MovingLogo'

let root: Root
let container: HTMLElement
let frames: FrameRequestCallback[] = []
let seen: (isOnScreen: boolean) => void = () => {}

class FakeIntersectionObserver {
  constructor(report: IntersectionObserverCallback) {
    seen = (isIntersecting) =>
      report([{ isIntersecting } as IntersectionObserverEntry], this as unknown as IntersectionObserver)
  }

  observe(): void {}

  disconnect(): void {}
}

function fireNow(): string | null | undefined {
  return container.querySelector('[data-logo="fire"]')?.getAttribute('d')
}

function passSeconds(count: number): void {
  for (let i = 0; i < count * 10; i++) {
    const [next] = frames.splice(0)

    next?.(performance.now() + i * 100)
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
    seen(false)
    passSeconds(3)
    expect(fireNow()).toBe(moved)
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

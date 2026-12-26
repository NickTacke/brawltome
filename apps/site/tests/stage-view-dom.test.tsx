import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'bun:test'
import { GlobalRegistrator } from '@happy-dom/global-registrator'
import { act, useRef } from 'react'
import { createRoot } from 'react-dom/client'
import { useStageView } from '../src/components/match/page/replay/use-stage-view'

type Report = (entries: IntersectionObserverEntry[]) => void

let report: Report = () => {}
let isInView = () => true
let leaves = 0

class FakeObserver {
  constructor(callback: Report) {
    report = callback
  }

  observe(): void {}

  disconnect(): void {}
}

function keepCheck(check: () => boolean): void {
  isInView = check
}

function countLeave(): void {
  leaves += 1
}

function Stage({ onCheck }: { onCheck: typeof keepCheck }) {
  const stageRef = useRef<HTMLDivElement>(null)

  const view = useStageView({ stageRef, onLeave: countLeave })

  onCheck(view.isSeen)

  return (
    <div ref={stageRef} data-any-seen={view.isInView}>
      <span id="viewer" />
    </div>
  )
}

// how much of a stage shows in a window, both by their heights
function show(seen: number, { stage, window }: { stage: number; window: number }): void {
  const entry = {
    intersectionRect: { height: seen },
    boundingClientRect: { height: stage },
    rootBounds: { height: window },
  }

  act(() => report([entry as IntersectionObserverEntry]))
}

function scrollTo(y: number): void {
  Object.defineProperty(window, 'scrollY', { configurable: true, value: y })
}

function fullscreen(element: Element | null): void {
  Object.defineProperty(document, 'fullscreenElement', { configurable: true, get: () => element })
}

beforeAll(() => {
  GlobalRegistrator.register({ url: 'https://brawltome.test/' })
  Reflect.set(globalThis, 'IS_REACT_ACT_ENVIRONMENT', true)
  Reflect.set(globalThis, 'IntersectionObserver', FakeObserver)
})

beforeEach(() => {
  scrollTo(500)

  const container = document.createElement('div')

  document.body.replaceChildren(container)
  fullscreen(null)
  leaves = 0
  act(() => createRoot(container).render(<Stage onCheck={keepCheck} />))
})

afterAll(async () => {
  await GlobalRegistrator.unregister()
  Reflect.deleteProperty(globalThis, 'IS_REACT_ACT_ENVIRONMENT')
  Reflect.deleteProperty(globalThis, 'IntersectionObserver')
})

describe('the replay', () => {
  test('is in view once enough of it shows, and leaves with its last bit', () => {
    show(0, { stage: 800, window: 1000 })
    expect(isInView()).toBe(false)
    expect(leaves).toBe(1)

    show(400, { stage: 800, window: 1000 })
    expect(isInView()).toBe(false)

    show(480, { stage: 800, window: 1000 })
    expect(isInView()).toBe(true)

    show(100, { stage: 800, window: 1000 })
    expect(isInView()).toBe(true)
    expect(leaves).toBe(1)
  })

  test('says when none of it is on the screen, for what goes with it to go too', () => {
    const isAnySeen = () => document.querySelector('[data-any-seen]')?.getAttribute('data-any-seen')

    show(0, { stage: 800, window: 1000 })
    expect(isAnySeen()).toBe('false')

    show(100, { stage: 800, window: 1000 })
    expect(isAnySeen()).toBe('true')
  })

  test('is in view in a window too low to ever show most of it', () => {
    show(0, { stage: 900, window: 393 })
    show(300, { stage: 900, window: 393 })

    expect(isInView()).toBe(true)
  })

  test('is in view at the top of the page, though its header leaves less room than that', () => {
    show(0, { stage: 480, window: 288 })
    show(158, { stage: 480, window: 288 })
    expect(isInView()).toBe(false)

    scrollTo(0)
    show(159, { stage: 480, window: 288 })
    expect(isInView()).toBe(true)
  })

  test('is in view in full screen, where its place on the page is empty', () => {
    fullscreen(document.querySelector('#viewer'))
    show(0, { stage: 0, window: 1000 })

    expect(isInView()).toBe(true)
    expect(leaves).toBe(0)
  })
})

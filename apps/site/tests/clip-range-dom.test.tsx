import { afterAll, afterEach, beforeAll, describe, expect, spyOn, test } from 'bun:test'
import type { ReplayClip, ReplayViewerHandle } from '@brawltome/replay-viewer'
import { GlobalRegistrator } from '@happy-dom/global-registrator'
import { act } from 'react'
import type { Root } from 'react-dom/client'
import { createRoot } from 'react-dom/client'
import { ClipRange } from '../src/components/match/page/timeline/ClipRange'
import { createStore } from '../src/components/match/viewer/time-store'

// a match of 100 seconds that starts at step 50
const clock = { startStep: 50, stepMs: 16 }
const clip = createStore<ReplayClip | null>(null)
const moved: ReplayClip[] = []
const seeks: number[] = []

const viewer: ReplayViewerHandle = {
  play: () => undefined,
  pause: () => undefined,
  toggle: () => undefined,
  seek: () => undefined,
  seekTime: () => undefined,
  stepBy: () => undefined,
  playTo: async () => 'arrived',
  getStep: () => 0,
  getCanvas: () => null,
  drawStill: () => false,
  makeVideo: async () => new Blob(),
  setClip: (next) => {
    // the viewer keeps an end a second from the other
    const kept = { ...next, fromStep: Math.min(next.fromStep, next.toStep - 63) }

    moved.push(kept)
    clip.set(kept)

    return kept
  },
}

let root: Root
let container: HTMLElement
let actBefore: PropertyDescriptor | undefined
let putBoxBack: () => void

beforeAll(() => {
  actBefore = Object.getOwnPropertyDescriptor(globalThis, 'IS_REACT_ACT_ENVIRONMENT')
  GlobalRegistrator.register()
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })

  const box = spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(() =>
    DOMRect.fromRect({ x: 100, width: 1000, height: 60 }),
  )

  // the page's classes outlive this file, so the next one gets them as they were
  putBoxBack = () => box.mockRestore()
})

afterEach(() => {
  act(() => root.unmount())
  container.remove()
  clip.set(null)
  moved.length = 0
  seeks.length = 0
})

afterAll(async () => {
  putBoxBack()
  await GlobalRegistrator.unregister()

  if (actBefore) {
    Object.defineProperty(globalThis, 'IS_REACT_ACT_ENVIRONMENT', actBefore)
  } else {
    Reflect.deleteProperty(globalThis, 'IS_REACT_ACT_ENVIRONMENT')
  }
})

function show(): void {
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)

  act(() => {
    root.render(
      <ClipRange
        clip={clip}
        clock={clock}
        durationMs={100_000}
        viewer={viewer}
        onSeek={(timeMs) => seeks.push(timeMs)}
      />,
    )
  })
}

const end = (name: string) => container.querySelector<HTMLElement>(`[role="slider"][aria-label="${name}"]`)

describe('the clip on the timeline', () => {
  test('is there while one is picked', () => {
    show()
    expect(container.innerHTML).toBe('')

    // from 10 to 20 seconds
    act(() => clip.set({ fromStep: 675, toStep: 1300 }))

    const frame = container.querySelector<HTMLElement>('[role="group"]')

    expect([frame?.style.left, frame?.style.width]).toEqual(['10%', '10%'])

    act(() => clip.set(null))
    expect(container.innerHTML).toBe('')
  })

  test('moves the end that is dragged, and shows the match there', () => {
    show()
    act(() => clip.set({ fromStep: 675, toStep: 1300 }))

    const start = end('Clip start')

    act(() => {
      start?.dispatchEvent(new PointerEvent('pointermove', { clientX: 150, pointerId: 1, bubbles: true }))
    })

    // the pointer only passes over it
    expect(moved).toEqual([])

    const drag = (type: string, clientX: number) =>
      act(() => {
        start?.dispatchEvent(new PointerEvent(type, { button: 0, clientX, pointerId: 1, bubbles: true }))
      })

    // taken hold of beside the clip, where the end stands, and 50 of 1000 pixels back
    drag('pointerdown', 194)
    drag('pointermove', 144)
    expect(moved).toEqual([{ fromStep: 363, toStep: 1300 }])
    expect(seeks).toEqual([5008])

    // past the other end the replay stays on the clip
    drag('pointermove', 900)
    expect(seeks.at(-1)).toBe(18_992)
  })

  test('moves an end by a tenth of a second with the arrow keys, and by a second with shift', () => {
    show()
    act(() => clip.set({ fromStep: 675, toStep: 1300 }))

    const press = (shiftKey: boolean) =>
      act(() => {
        end('Clip end')?.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', shiftKey, bubbles: true }))
      })

    press(false)
    press(true)

    expect(seeks.map(Math.round)).toEqual([19_904, 18_912])
  })
})

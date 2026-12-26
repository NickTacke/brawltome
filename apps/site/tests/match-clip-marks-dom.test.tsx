import { afterAll, beforeAll, beforeEach, describe, expect, jest, test } from 'bun:test'
import { GlobalRegistrator } from '@happy-dom/global-registrator'
import { act, useRef } from 'react'
import type { Root } from 'react-dom/client'
import { createRoot } from 'react-dom/client'
import type { Clip } from '../src/components/match/page/clips/clip'
import { ClipMarksContext, useClipMarks, walkMarks } from '../src/components/match/page/clips/clip-marks'
import type { MarkPlace } from '../src/components/match/page/clips/pointing'
import { useStageView } from '../src/components/match/page/replay/use-stage-view'

const calls: string[] = []
const clipOf = (key: string) => ({ key }) as Clip
const clips = [clipOf('first'), clipOf('second')]
let current: Clip | null = null
let isByFinger = false
let root: Root
let box: HTMLElement
let show: (share: number) => void = () => {}
let whenSeen: ((run: () => void) => void) | null = null

const marks = {
  control: {
    enter: ({ isByKey }: { isByKey: boolean }, afterMs?: number) =>
      calls.push(`enter ${isByKey ? 'by key' : 'by pointer'}${afterMs === 0 ? ' at once' : ''}`),
    leave: () => calls.push('leave'),
    close: () => calls.push('close'),
    scrolled: () => {},
  },
  play: (played: Clip[], index: number, _mark: HTMLElement, isByKey: boolean) =>
    calls.push(`play ${played[index]?.key}${isByKey ? ' by key' : ''}`),
  current: () => current,
  isByFinger: () => isByFinger,
}

function Marks({ place }: { place: MarkPlace }) {
  const mark = useClipMarks(place)

  return (
    <div role="toolbar" tabIndex={-1} onKeyDown={walkMarks}>
      <button type="button" {...mark(clips)}>
        one
      </button>
      <button type="button" {...mark([])}>
        two
      </button>
    </div>
  )
}

function keepWhenSeen(next: (run: () => void) => void): void {
  whenSeen = next
}

function Stage({ onView }: { onView: typeof keepWhenSeen }) {
  const stageRef = useRef<HTMLDivElement>(null)
  const view = useStageView({ stageRef, onLeave: () => calls.push('left') })

  onView(view.whenSeen)

  return <div ref={stageRef} />
}

function buttons(): HTMLButtonElement[] {
  return [...box.querySelectorAll('button')]
}

function press(detail: number): void {
  act(() => {
    buttons()[0]?.dispatchEvent(new MouseEvent('click', { bubbles: true, detail }))
  })
}

function point(type: string, pointerType: string): void {
  act(() => {
    buttons()[0]?.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerType, clientX: 5 }))
  })
}

beforeAll(() => {
  GlobalRegistrator.register()

  Object.assign(globalThis, {
    IS_REACT_ACT_ENVIRONMENT: true,
    IntersectionObserver: class {
      constructor(onChange: IntersectionObserverCallback) {
        show = (share) => {
          const entry = {
            intersectionRect: { height: share * 500 },
            boundingClientRect: { height: 500 },
            rootBounds: { height: 1000 },
          } as IntersectionObserverEntry

          onChange([entry], this as unknown as IntersectionObserver)
        }
      }
      observe = jest.fn()
      disconnect = jest.fn()
    },
  })
})

afterAll(async () => {
  await GlobalRegistrator.unregister()
})

beforeEach(() => {
  calls.length = 0
  current = null
  isByFinger = false
  box = document.createElement('div')
  document.body.append(box)
  root = createRoot(box)
})

describe('a mark that stands for clips', () => {
  beforeEach(() => {
    act(() =>
      root.render(
        <ClipMarksContext value={marks}>
          <Marks place="screen" />
        </ClipMarksContext>,
      ),
    )
  })

  test('is pointed at by a mouse and not by a finger', () => {
    point('pointerover', 'touch')
    expect(calls).toEqual([])

    point('pointerover', 'mouse')
    expect(calls).toEqual(['enter by pointer'])
  })

  test('plays on the screen at once for a tap, also when its click does not say it was one', () => {
    isByFinger = true
    press(1)

    expect(calls).toEqual(['enter by pointer at once'])
  })

  test('opens nothing where no film plays its clips, and is still pressed', () => {
    act(() =>
      root.render(
        <ClipMarksContext value={marks}>
          <Marks place="page" />
        </ClipMarksContext>,
      ),
    )

    point('pointerover', 'mouse')
    expect(calls).toEqual([])

    press(1)
    expect(calls).toEqual(['close', 'play first'])
  })

  test('plays the clip being shown when pressed, or its first', () => {
    press(1)
    expect(calls).toEqual(['close', 'play first'])

    current = clips[1] ?? null
    press(0)
    expect(calls.at(-1)).toBe('play second by key')
  })

  test('is walked to with the arrow keys', () => {
    const [first, second] = buttons()

    act(() => first?.focus())

    act(() => {
      first?.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }))
    })

    expect(document.activeElement).toBe(second ?? null)
  })

  test('leaves the arrows to the browser when they are a shortcut of its own', () => {
    const [first] = buttons()
    const back = new KeyboardEvent('keydown', { key: 'ArrowRight', altKey: true, bubbles: true, cancelable: true })

    act(() => first?.focus())

    act(() => {
      first?.dispatchEvent(back)
    })

    expect(back.defaultPrevented).toBe(false)
    expect(document.activeElement).toBe(first ?? null)
  })
})

describe('the stage', () => {
  beforeEach(() => act(() => root.render(<Stage onView={keepWhenSeen} />)))

  test('is stopped once when it is out of view', () => {
    show(1)
    show(0.3)
    expect(calls).toEqual([])

    show(0)
    show(0)
    expect(calls).toEqual(['left'])
  })

  test('plays what was asked for once it can be seen, the last one asked for', () => {
    whenSeen?.(() => calls.push('now'))
    expect(calls).toEqual(['now'])

    // from further down the page
    Object.defineProperty(window, 'scrollY', { configurable: true, value: 1400 })
    show(0)
    whenSeen?.(() => calls.push('early'))
    whenSeen?.(() => calls.push('late'))
    show(0.3)
    expect(calls).toEqual(['now', 'left'])

    show(0.7)
    expect(calls).toEqual(['now', 'left', 'late'])
  })
})

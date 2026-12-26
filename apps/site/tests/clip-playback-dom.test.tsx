import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, spyOn, test } from 'bun:test'
import type { ReplayViewerHandle } from '@brawltome/replay-viewer'
import { GlobalRegistrator } from '@happy-dom/global-registrator'
import { act, useRef } from 'react'
import type { Root } from 'react-dom/client'
import { createRoot } from 'react-dom/client'
import type { Clip } from '../src/components/match/page/clips/clip'
import { ClipMarksContext, useClipMarks } from '../src/components/match/page/clips/clip-marks'
import { useClipPlayback } from '../src/components/match/page/clips/use-clip-playback'

const calls: string[] = []
const viewer = { pause: () => calls.push('pause') } as unknown as ReplayViewerHandle
const clips = ['nAir', 'sAir', 'rec'].map((key) => ({ key }) as Clip)

let root: Root
let box: HTMLElement
let show: (seen: number) => void = () => {}

function playClip({ key }: Clip): void {
  calls.push(`play ${key}`)
}

function Mark() {
  const mark = useClipMarks('screen')

  return (
    <button type="button" id="mark" {...mark(clips)}>
      mark
    </button>
  )
}

function Page() {
  const stageRef = useRef<HTMLDivElement>(null)
  const { wayBack, pointing } = useClipPlayback({ stageRef, viewer, playClip })

  return (
    <ClipMarksContext value={pointing.marks}>
      <div ref={stageRef}>
        <button type="button" className="btv-play">
          play
        </button>
      </div>
      {wayBack.title === null ? null : (
        <button type="button" id="back" onClick={wayBack.goBack}>
          {wayBack.title}
        </button>
      )}
      <button type="button" id="next" onClick={() => wayBack.step(1)}>
        {wayBack.index + 1} of {wayBack.count}
      </button>
      <button type="button" id="again" onClick={wayBack.replay}>
        again
      </button>
      <button type="button" id="previous" onClick={() => wayBack.step(-1)}>
        previous
      </button>
      <section data-title="Stocks" data-film-on={pointing.pointed !== null}>
        <Mark />
      </section>
    </ClipMarksContext>
  )
}

function press(id: string, detail = 1): void {
  act(() => {
    box.querySelector(id)?.dispatchEvent(new MouseEvent('click', { bubbles: true, detail }))
  })
}

beforeAll(() => {
  GlobalRegistrator.register()

  Object.assign(globalThis, {
    IS_REACT_ACT_ENVIRONMENT: true,
    IntersectionObserver: class {
      constructor(onChange: IntersectionObserverCallback) {
        show = (seen) => {
          const entry = {
            intersectionRect: { height: seen * 500 },
            boundingClientRect: { height: 500 },
            rootBounds: { height: 1000 },
          } as IntersectionObserverEntry

          act(() => onChange([entry], this as unknown as IntersectionObserver))
        }
      }

      observe(): void {}

      disconnect(): void {}
    },
  })

  window.scrollTo = ((to: ScrollToOptions) => calls.push(`scroll to ${to.top}`)) as typeof window.scrollTo
})

afterAll(async () => {
  await GlobalRegistrator.unregister()
  Reflect.deleteProperty(globalThis, 'IS_REACT_ACT_ENVIRONMENT')
  Reflect.deleteProperty(globalThis, 'IntersectionObserver')
})

beforeEach(() => {
  box = document.createElement('div')
  document.body.append(box)
  root = createRoot(box)
  act(() => root.render(<Page />))
  Object.defineProperty(window, 'scrollY', { configurable: true, value: 1400 })
  show(0)
  calls.length = 0
})

afterEach(() => {
  act(() => root.unmount())
  box.remove()
})

describe('a pressed mark', () => {
  test('takes the page to the replay, which plays its clip once it is there', () => {
    press('#mark')
    expect(calls).toEqual(['scroll to 0'])

    show(1)
    expect(calls).toEqual(['scroll to 0', 'play nAir'])
    expect(box.querySelector('#back')?.textContent).toBe('Stocks')
  })

  test('is come back to, and by key gets the focus again', () => {
    press('#mark', 0)
    expect(document.activeElement?.className).toBe('btv-play')

    press('#back')
    expect(calls.at(-1)).toBe('scroll to 1400')
    expect(document.activeElement?.id).toBe('mark')
    expect(box.querySelector('#back')).toBeNull()
  })

  test('has its other clips played one by one, round to the first again', () => {
    press('#mark')
    show(1)
    calls.length = 0

    expect(box.querySelector('#next')?.textContent).toBe('1 of 3')

    press('#next')
    press('#next')
    press('#next')
    press('#previous')

    expect(calls).toEqual(['play sAir', 'play rec', 'play nAir', 'play rec'])
    expect(box.querySelector('#next')?.textContent).toBe('3 of 3')
  })

  test('waits for the replay when the page was scrolled in the same frame, and keeps the way back', () => {
    show(1)
    calls.length = 0

    const stage = box.querySelector('.btv-play')?.parentElement

    spyOn(stage as HTMLElement, 'getBoundingClientRect').mockReturnValue({
      top: -900,
      bottom: -100,
      height: 800,
    } as DOMRect)

    press('#mark')
    show(0)
    expect(calls).toEqual(['scroll to 0'])

    show(1)
    expect(calls).toEqual(['scroll to 0', 'play nAir'])
    expect(box.querySelector('#back')).not.toBeNull()
  })

  test('is watched again as itself, wherever the replay has got to', () => {
    press('#mark')
    show(1)
    press('#next')
    calls.length = 0

    press('#again')
    expect(calls).toEqual(['play sAir'])
  })

  test('is over with the way back, also when the replay was never reached', () => {
    press('#mark')
    press('#back')
    calls.length = 0

    show(1)
    expect(calls).toEqual([])
  })

  test('offers no way back once the reader has scrolled off by hand', () => {
    press('#mark')
    show(1)
    show(0)

    expect(calls.at(-1)).toBe('pause')
    expect(box.querySelector('#back')).toBeNull()
  })
})

describe('a film', () => {
  test('a finger started is over at a press beside the marks, and not at a press on a button', () => {
    const isOn = () => box.querySelector('section')?.getAttribute('data-film-on')

    const pressDown = (target: Element | null) =>
      act(() => {
        target?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerType: 'touch' }))
      })

    act(() => {
      box
        .querySelector('#mark')
        ?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerType: 'touch' }))
    })

    // as safari sends the click of a tap
    press('#mark')

    expect(isOn()).toBe('true')

    pressDown(box.querySelector('#next'))

    expect(isOn()).toBe('true')

    pressDown(box.querySelector('section'))

    expect(isOn()).toBe('false')
  })
})

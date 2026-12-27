import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, jest, test } from 'bun:test'
import { GlobalRegistrator } from '@happy-dom/global-registrator'
import { act } from 'react'
import type { Root } from 'react-dom/client'
import { createRoot } from 'react-dom/client'
import { useDodgePick } from '../src/components/match/page/below/use-dodge-pick'
import { FAST_AFTER_MS, PASSING_AFTER_MS } from '../src/components/match/page/below/use-rested'
import { CLOSE_AFTER_MS, OPEN_AFTER_MS } from '../src/components/match/page/clips/pointing'

// the picture and the graph stand to the right of the list
const beside = { left: 300, right: 1400, top: 0, bottom: 600 }

let root: Root
let box: HTMLElement

// two rows, a way of the graph and the picture, and what the section would be about
function Section() {
  const pick = useDodgePick('all', () => beside)

  return (
    <div data-chosen={pick.chosen} data-way={pick.way ?? ''} data-kept={pick.kept ?? ''} data-asked={pick.isAsked}>
      <button type="button" id="all" {...pick.rowPropsOf('all')} />
      <button type="button" id="string" {...pick.rowPropsOf('string')} />
      <button type="button" id="in" {...pick.wayPropsOf('in')} />
      <button type="button" id="screen" {...pick.screenProps} />
      <button type="button" id="left" onClick={pick.rest} />
    </div>
  )
}

function shows(name: 'chosen' | 'way' | 'kept' | 'asked'): string {
  return box.querySelector('div')?.getAttribute(`data-${name}`) ?? ''
}

type At = { x?: number; y?: number; pointerType?: string }

function point(id: string, type: 'pointerover' | 'pointerout' | 'pointermove', at: At = {}): void {
  const { x = 0, y = 0, pointerType = 'mouse' } = at
  const event = new PointerEvent(type, { bubbles: true, pointerType, clientX: x, clientY: y })

  act(() => {
    box.querySelector(`#${id}`)?.dispatchEvent(event)
  })
}

// what goes down says what it is. the click after it doesn't: safari calls a finger's a mouse's too
function press(id: string, pointerType = 'mouse'): void {
  act(() => {
    const pressed = box.querySelector(`#${id}`)

    pressed?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerType }))
    pressed?.dispatchEvent(new PointerEvent('click', { bubbles: true, pointerType: 'mouse' }))
  })
}

function moveFocus(id: string, type: 'focusin' | 'focusout'): void {
  const element = box.querySelector<HTMLElement>(`#${id}`)

  // the test page never says a key moved the focus, so what gets it says it does
  if (element) {
    Object.defineProperty(element, 'matches', { value: () => true, configurable: true })
  }

  act(() => {
    element?.dispatchEvent(new FocusEvent(type, { bubbles: true }))
  })
}

function wait(ms: number): void {
  act(() => {
    jest.advanceTimersByTime(ms)
  })
}

function rest(id: string): void {
  point(id, 'pointerover')
  wait(OPEN_AFTER_MS)
}

beforeAll(() => {
  GlobalRegistrator.register()
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
})

afterAll(async () => {
  await GlobalRegistrator.unregister()
})

beforeEach(() => {
  jest.useFakeTimers()
  box = document.createElement('div')
  document.body.append(box)
  root = createRoot(box)
  act(() => root.render(<Section />))
})

afterEach(() => {
  act(() => root.unmount())
  box.remove()
  jest.useRealTimers()
})

describe('the row that is chosen', () => {
  test('is all dodges before anything is touched, and nothing plays', () => {
    expect(shows('chosen')).toBe('all')
    expect(shows('asked')).toBe('false')
  })

  test('is the one the pointer rests on, not one it crosses', () => {
    point('string', 'pointerover')
    wait(OPEN_AFTER_MS - 1)
    expect(shows('chosen')).toBe('all')

    wait(1)
    expect(shows('chosen')).toBe('string')
    expect(shows('asked')).toBe('true')
  })

  test('stays chosen when the pointer leaves, and only the film ends', () => {
    rest('string')
    point('string', 'pointerout')
    wait(CLOSE_AFTER_MS)

    expect(shows('chosen')).toBe('string')
    expect(shows('asked')).toBe('false')
  })

  test('is not changed by a pointer that crosses a row on its way to the graph', () => {
    rest('string')
    point('string', 'pointermove', { x: 100, y: 100 })
    point('string', 'pointerout')
    point('all', 'pointerover', { x: 130, y: 110 })
    point('all', 'pointermove', { x: 160, y: 120 })
    wait(OPEN_AFTER_MS)
    point('all', 'pointerout')
    point('in', 'pointerover', { x: 900, y: 300 })
    wait(FAST_AFTER_MS)

    expect(shows('chosen')).toBe('string')
    expect(shows('way')).toBe('in')
  })

  test('is not changed by a fast pointer that crosses a row on its way out', () => {
    rest('string')
    point('string', 'pointermove', { x: 250, y: 100 })
    wait(20)
    point('all', 'pointerover', { x: 150, y: 100 })
    wait(OPEN_AFTER_MS)
    expect(shows('chosen')).toBe('string')

    wait(FAST_AFTER_MS - OPEN_AFTER_MS)
    expect(shows('chosen')).toBe('all')
  })

  test('is the row a pointer on its way stops on', () => {
    rest('string')
    point('string', 'pointermove', { x: 100, y: 100 })
    point('all', 'pointerover', { x: 130, y: 110 })
    wait(PASSING_AFTER_MS - 1)
    expect(shows('chosen')).toBe('string')

    wait(1)
    expect(shows('chosen')).toBe('all')
  })

  test('is the next row for a pointer that goes down the list', () => {
    rest('all')
    point('all', 'pointermove', { x: 100, y: 100 })
    point('string', 'pointerover', { x: 100, y: 130 })
    wait(OPEN_AFTER_MS)

    expect(shows('chosen')).toBe('string')
  })

  test('is the one that is pressed, by a finger too, which also plays it', () => {
    point('string', 'pointerover', { pointerType: 'touch' })
    wait(OPEN_AFTER_MS)
    expect(shows('chosen')).toBe('all')

    press('string', 'touch')
    expect(shows('chosen')).toBe('string')
    expect(shows('asked')).toBe('true')

    press('left')
    expect(shows('asked')).toBe('false')
    expect(shows('chosen')).toBe('string')
  })
})

describe('a way of the graph', () => {
  test('is looked at within the chosen row while the pointer rests on it, then it is the row again', () => {
    rest('string')
    point('string', 'pointerout')
    rest('in')
    expect(shows('way')).toBe('in')
    expect(shows('chosen')).toBe('string')

    point('in', 'pointerout')
    wait(CLOSE_AFTER_MS)
    expect(shows('way')).toBe('')
    expect(shows('chosen')).toBe('string')
  })

  test('is kept by a press, and let go by a second or by another row', () => {
    press('in')
    expect(shows('kept')).toBe('in')
    expect(shows('way')).toBe('in')

    press('in')
    expect(shows('kept')).toBe('')

    press('in')
    press('string')
    expect(shows('kept')).toBe('')
    expect(shows('chosen')).toBe('string')
  })

  test('stays kept while the pointer is on the picture, which plays it', () => {
    press('in')
    rest('screen')

    expect(shows('way')).toBe('in')
    expect(shows('asked')).toBe('true')
  })
})

describe('the keyboard', () => {
  test('chooses the row it comes to', () => {
    moveFocus('string', 'focusin')
    wait(0)

    expect(shows('chosen')).toBe('string')
    expect(shows('asked')).toBe('true')
  })

  test('starts a film that ends when the picture leaves the screen', () => {
    moveFocus('string', 'focusin')
    wait(0)
    press('left')

    expect(shows('asked')).toBe('false')
    expect(shows('chosen')).toBe('string')
  })

  test('leaves the film alone when a press takes the focus from another row', () => {
    moveFocus('all', 'focusin')
    wait(0)
    rest('string')
    moveFocus('all', 'focusout')
    wait(CLOSE_AFTER_MS)

    expect(shows('asked')).toBe('true')
  })
})

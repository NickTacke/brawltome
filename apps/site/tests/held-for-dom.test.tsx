import { afterAll, beforeAll, describe, expect, jest, test } from 'bun:test'
import { GlobalRegistrator } from '@happy-dom/global-registrator'
import { act } from 'react'
import type { Root } from 'react-dom/client'
import { createRoot } from 'react-dom/client'
import { useHeldFor } from '../src/components/match/stage/use-held-for'

// a held condition in a browser-like dom, on the test's own clock

const delayMs = 100

// the hook's latest result, as the component last rendered it
let isHeld = false
let root: Root

function Holder({ isOn, onRender }: { isOn: boolean; onRender: (latest: boolean) => void }) {
  onRender(useHeldFor(isOn, delayMs))

  return null
}

function keepIsHeld(latest: boolean): void {
  isHeld = latest
}

function render(isOn: boolean): void {
  act(() => root.render(<Holder isOn={isOn} onRender={keepIsHeld} />))
}

function wait(durationMs: number): void {
  act(() => {
    jest.advanceTimersByTime(durationMs)
  })
}

beforeAll(() => {
  GlobalRegistrator.register()
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
})

afterAll(async () => {
  await GlobalRegistrator.unregister()
})

describe('a held condition', () => {
  test('holds after the delay, stops at once, and waits the whole delay again', () => {
    jest.useFakeTimers()
    root = createRoot(document.createElement('div'))
    render(true)

    expect(isHeld).toBe(false)

    wait(delayMs)

    expect(isHeld).toBe(true)

    render(false)

    expect(isHeld).toBe(false)

    render(true)
    wait(delayMs / 2)

    expect(isHeld).toBe(false)

    wait(delayMs / 2)

    expect(isHeld).toBe(true)

    act(() => root.unmount())
    jest.useRealTimers()
  })
})

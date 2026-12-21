import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { GlobalRegistrator } from '@happy-dom/global-registrator'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { TimelineScrubber } from '../src/components/match/review/TimelineScrubber'

beforeAll(() => {
  GlobalRegistrator.register()
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
})

afterAll(async () => {
  await GlobalRegistrator.unregister()
})

function pressOn(
  hasKeys: boolean,
  keys: string[],
  modifiers: KeyboardEventInit = {},
): { seeks: number[]; prevented: boolean[] } {
  const seeks: number[] = []
  const prevented: boolean[] = []
  const container = document.createElement('div')
  const root = createRoot(container)

  document.body.append(container)

  act(() =>
    root.render(
      <TimelineScrubber
        label="Match time"
        timeMs={5000}
        durationMs={60_000}
        onSeek={(timeMs) => seeks.push(timeMs)}
        hasKeys={hasKeys}
      />,
    ),
  )

  const slider = container.querySelector('[role="slider"]')

  for (const key of keys) {
    const event = new KeyboardEvent('keydown', { ...modifiers, key, bubbles: true, cancelable: true })

    act(() => {
      slider?.dispatchEvent(event)
    })

    prevented.push(event.defaultPrevented)
  }

  act(() => root.unmount())
  container.remove()

  return { seeks, prevented }
}

describe('the lanes scrubber keys', () => {
  test('move a second, ten seconds, or to either end, inside the match', () => {
    const { seeks, prevented } = pressOn(true, ['ArrowRight', 'ArrowLeft', 'PageUp', 'PageDown', 'Home', 'End', 'k'])

    expect(seeks).toEqual([6000, 4000, 15_000, 0, 0, 60_000])
    expect(prevented).toEqual([true, true, true, true, true, true, false])
  })

  test('leave a key with Alt, Ctrl or Cmd to the browser', () => {
    const presses = [{ altKey: true }, { ctrlKey: true }, { metaKey: true }].map((modifiers) =>
      pressOn(true, ['ArrowLeft'], modifiers),
    )

    expect(presses.flatMap((press) => press.seeks)).toEqual([])
    expect(presses.flatMap((press) => press.prevented)).toEqual([false, false, false])
  })

  test('are left alone where the page moves the replay itself', () => {
    const { seeks, prevented } = pressOn(false, ['ArrowRight'])

    expect(seeks).toEqual([])
    expect(prevented).toEqual([false])
  })
})

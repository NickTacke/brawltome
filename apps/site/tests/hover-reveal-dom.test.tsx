import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from 'bun:test'
import { GlobalRegistrator } from '@happy-dom/global-registrator'
import { act } from 'react'
import type { Root } from 'react-dom/client'
import { createRoot } from 'react-dom/client'
import { HoverReveal } from '../src/components/player/HoverReveal'

let root: Root
let trigger: HTMLButtonElement
let nextButton: HTMLButtonElement

beforeAll(() => {
  GlobalRegistrator.register()
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
})

afterAll(async () => {
  await GlobalRegistrator.unregister()
})

beforeEach(() => {
  const container = document.createElement('div')

  document.body.append(container)
  root = createRoot(container)

  act(() =>
    root.render(
      <>
        <HoverReveal label="Names" trigger="Names">
          Old names
        </HoverReveal>
        <button type="button">Next</button>
      </>,
    ),
  )

  const [first, second] = container.querySelectorAll('button')

  if (!first || !second) {
    throw new Error('render the panel: a button is missing')
  }

  trigger = first
  nextButton = second

  act(() => trigger.focus())
  act(() => trigger.click())
})

afterEach(() => {
  act(() => root.unmount())
  document.body.replaceChildren()
})

describe('a panel opened from the keyboard', () => {
  test('stays open while the focus is on its button', () => {
    expect(trigger.getAttribute('aria-expanded')).toBe('true')
  })

  test('closes with Escape, also where the focus alone would keep it open', () => {
    act(() => {
      trigger.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    })

    expect(trigger.getAttribute('aria-expanded')).toBe('false')
    expect(document.activeElement).not.toBe(trigger)
  })

  test('closes when the focus moves on', () => {
    act(() => nextButton.focus())

    expect(trigger.getAttribute('aria-expanded')).toBe('false')
  })
})

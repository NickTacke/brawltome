import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, mock, test } from 'bun:test'
import { GlobalRegistrator } from '@happy-dom/global-registrator'
import { act } from 'react'
import type { Root } from 'react-dom/client'
import { createRoot } from 'react-dom/client'
import { LegendPicker } from '../src/components/leaderboard/LegendPicker'

const onLegend = mock((_legend: string | undefined) => undefined)

let root: Root
let container: HTMLElement

beforeAll(() => {
  GlobalRegistrator.register()
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
})

afterAll(async () => {
  await GlobalRegistrator.unregister()
})

beforeEach(() => {
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})

afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
  onLegend.mockClear()
})

function findButton(label: string): HTMLButtonElement | undefined {
  const buttons = [...container.querySelectorAll('button')]

  return buttons.find((button) => (button.getAttribute('aria-label') ?? button.textContent) === label)
}

async function press(label: string) {
  await act(async () => findButton(label)?.click())
}

async function openPicker(legend?: string) {
  await act(async () => root.render(<LegendPicker legend={legend} onLegend={onLegend} />))
  await press(legend ? 'Legend: Wu Shang' : 'Legend: All legends')
}

describe('the legend picker', () => {
  test('picks a legend by its picture and closes', async () => {
    await openPicker()
    await press('Ada')

    expect(onLegend.mock.calls).toEqual([['ada']])
    expect(container.querySelectorAll('button')).toHaveLength(1)
  })

  test('forgets the legend that was pointed at when it closes', async () => {
    await openPicker()
    await act(async () => findButton('Asuri')?.focus())
    expect(container.textContent).toContain('Asuri')

    await act(async () => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })))
    expect(container.querySelectorAll('button')).toHaveLength(1)

    // a mouse leaves the focus on the trigger
    await act(async () =>
      findButton('Legend: All legends')?.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 })),
    )

    expect(container.textContent).toContain('Pick a legend')
  })

  test('goes back to everybody, which it only offers once a legend is picked', async () => {
    await openPicker()
    expect(findButton('All legends')).toBeUndefined()
    await press('Legend: All legends')

    await openPicker('wu shang')
    await press('All legends')

    expect(onLegend.mock.calls).toEqual([[undefined]])
  })
})

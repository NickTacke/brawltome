import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { GlobalRegistrator } from '@happy-dom/global-registrator'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { PageControls } from '../src/components/Pager'

// the page box in a browser-like dom

function ignore(): void {}

beforeAll(() => {
  GlobalRegistrator.register()
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
})

afterAll(async () => {
  await GlobalRegistrator.unregister()
})

describe('the page box', () => {
  test('shows a page turned from outside', () => {
    const container = document.createElement('div')
    const root = createRoot(container)

    act(() => root.render(<PageControls label="Players" page={2} pages={5} onPage={ignore} />))

    const input = container.querySelector('input')

    expect(input?.value).toBe('2')

    act(() => root.render(<PageControls label="Players" page={3} pages={5} onPage={ignore} />))

    expect(input?.value).toBe('3')

    act(() => root.unmount())
  })
})

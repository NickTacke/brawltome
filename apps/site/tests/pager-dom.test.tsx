import { describe, expect, test } from 'bun:test'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { PageControls } from '../src/components/Pager'
import { installDom } from './dom'

function ignore(): void {}

installDom()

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

import { describe, expect, test } from 'bun:test'
import { renderToStaticMarkup } from 'react-dom/server'
import type { StatusView } from '../ui/overlay/overlay-view'
import { StatusCard } from '../ui/overlay/StatusCard'

function render(status: StatusView): string {
  return renderToStaticMarkup(<StatusCard status={status} />)
}

function textOf(html: string): string {
  return html.replaceAll(/<[^>]*>/g, '')
}

describe('status card', () => {
  test('connecting spins until the app can read the game', () => {
    const html = render({ state: 'connecting' })

    expect(textOf(html)).toBe('BrawlTomeConnecting to Brawlhalla')
    expect(html).toContain('class="spinner"')
  })

  test('ready names the patch it reads', () => {
    const html = render({ state: 'ready', patch: '11.01' })

    expect(textOf(html)).toBe('BrawlTomeReady·Patch 11.01')
    expect(html).toContain('class="status-ready"')
    expect(html).not.toContain('class="spinner"')
  })

  test('an unsupported patch says so', () => {
    const html = render({ state: 'unsupported', patch: '11.02' })

    expect(textOf(html)).toBe('BrawlTomePatch 11.02 isn&#x27;t supported yet')
    expect(html).toContain('class="sub status-warn"')
  })

  test('a game version without a patch still says it is unsupported', () => {
    expect(textOf(render({ state: 'unsupported', patch: null }))).toBe(
      'BrawlTomeThis game version isn&#x27;t supported yet',
    )
  })
})

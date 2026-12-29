import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { gunzipSync } from 'node:zlib'
import type { MatchDetailContract } from '@brawltome/contracts'
import { GlobalRegistrator } from '@happy-dom/global-registrator'
import { act } from 'react'
import type { Root } from 'react-dom/client'
import { createRoot } from 'react-dom/client'
import { MatchByKind } from '../src/components/match/MatchByKind'
// the page loads the viewer on demand; importing it here first keeps its download out of these tests' timing
import '../src/components/match/viewer/ViewerReplay'
import { matchDetailOf } from './match-fixtures'

type Art = MatchDetailContract['art']

// a real ranked match as the replay api answers it, the one the viewer's demo plays
const demoReplay = resolve(import.meta.dir, '../../../packages/replay-viewer/demo/public/duel.replay.json.gz')
const replay: { timeline: unknown } = JSON.parse(gunzipSync(readFileSync(demoReplay)).toString('utf8'))
const readyArt: Art = { state: 'ready', manifestUrl: 'https://art.test/m.json', baseUrl: 'https://art.test/' }
const swappedGlobals = ['fetch', 'requestAnimationFrame', 'cancelAnimationFrame', 'IS_REACT_ACT_ENVIRONMENT'] as const

let globalsBefore: Map<string, PropertyDescriptor | undefined>

beforeAll(() => {
  globalsBefore = new Map(swappedGlobals.map((name) => [name, Object.getOwnPropertyDescriptor(globalThis, name)]))

  GlobalRegistrator.register()
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })

  // the timeline arrives; the art never does, so the viewer waits on its first frame
  globalThis.fetch = (async (url: string) =>
    String(url).includes('/timeline/')
      ? Response.json(replay.timeline)
      : new Promise<Response>(() => {})) as unknown as typeof fetch

  globalThis.requestAnimationFrame = () => 0
  globalThis.cancelAnimationFrame = () => undefined
})

afterAll(async () => {
  await GlobalRegistrator.unregister()

  for (const [name, descriptor] of globalsBefore) {
    if (descriptor) {
      Object.defineProperty(globalThis, name, descriptor)
    } else {
      Reflect.deleteProperty(globalThis, name)
    }
  }
})

const longestWaitMs = 4_000

// reading a whole match takes a busy machine far longer than an idle one
async function waitForPlayer(container: ParentNode): Promise<void> {
  const givesUpAt = Date.now() + longestWaitMs

  while (container.querySelector('.btv canvas') === null) {
    if (Date.now() > givesUpAt) {
      throw new Error(`wait for the match player: no canvas after ${longestWaitMs} ms`)
    }

    await act(() => Bun.sleep(5))
  }
}

function buttonNamed(root: ParentNode, name: string): HTMLButtonElement | undefined {
  return [...root.querySelectorAll('button')].find((button) => button.textContent?.trim() === name)
}

describe('the match page playing a loaded replay in the viewer', () => {
  test('mounts the player once the timeline is in, without rendering again and again', async () => {
    const container = document.createElement('div')
    const root: Root = createRoot(container)

    document.body.append(container)

    await act(async () => root.render(<MatchByKind match={matchDetailOf('duel-a', readyArt)} isViewer />))

    await waitForPlayer(container)

    // what goes wrong right after mounting has to fail here too
    await act(() => Bun.sleep(20))

    expect(container.querySelector('.btv canvas')).not.toBeNull()

    await act(async () => root.unmount())
    container.remove()
  })

  test('a press on the lead hands the keys to the replay', async () => {
    const container = document.createElement('div')
    const root: Root = createRoot(container)

    document.body.append(container)

    await act(async () => root.render(<MatchByKind match={matchDetailOf('duel-a', readyArt)} isViewer />))
    await waitForPlayer(container)

    const leadScrubber = container.querySelector<HTMLElement>('[data-lead="upright"] [role="slider"]')

    // a press focuses what it lands on, after its pointer events on a tap
    await act(async () => leadScrubber?.focus())

    expect(leadScrubber).not.toBeNull()
    expect(document.activeElement?.className).toBe('btv-track')

    await act(async () => root.unmount())
    container.remove()
  })

  test('Esc that closes the View menu keeps the review on, with focus in it', async () => {
    const container = document.createElement('div')
    const root: Root = createRoot(container)

    document.body.append(container)

    await act(async () => root.render(<MatchByKind match={matchDetailOf('duel-a', readyArt)} isViewer />))
    await waitForPlayer(container)
    await act(async () => buttonNamed(container, 'Review')?.click())

    const view = container.querySelector<HTMLButtonElement>('.btv-view .btv-menu-button')

    await act(async () => view?.click())

    const choice = container.querySelector<HTMLButtonElement>('.btv-choice')

    choice?.focus()

    await act(async () => {
      choice?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))
    })

    expect(view?.getAttribute('aria-expanded')).toBe('false')
    expect(buttonNamed(container, 'Review')?.getAttribute('aria-pressed')).toBe('true')

    await act(async () => root.unmount())
    container.remove()
  })

  test('Esc that closes the View menu keeps the review on, with nothing focused', async () => {
    const container = document.createElement('div')
    const root: Root = createRoot(container)

    document.body.append(container)

    await act(async () => root.render(<MatchByKind match={matchDetailOf('duel-a', readyArt)} isViewer />))
    await waitForPlayer(container)
    await act(async () => buttonNamed(container, 'Review')?.click())

    // a click doesn't focus a button on Safari, so focus stays on the page
    const view = container.querySelector<HTMLButtonElement>('.btv-view .btv-menu-button')

    await act(async () => {
      view?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))
      view?.click()
    })

    ;(document.activeElement as HTMLElement | null)?.blur()

    await act(async () => {
      document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))
    })

    expect(view?.getAttribute('aria-expanded')).toBe('false')
    expect(buttonNamed(container, 'Review')?.getAttribute('aria-pressed')).toBe('true')

    await act(async () => root.unmount())
    container.remove()
  })
})

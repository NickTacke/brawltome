import { afterAll, afterEach, beforeAll, beforeEach, expect, mock, test } from 'bun:test'
import { GlobalRegistrator } from '@happy-dom/global-registrator'
import type { ReactNode } from 'react'
import { act } from 'react'
import type { Root } from 'react-dom/client'
import { createRoot } from 'react-dom/client'
import { GamePlayer } from '../src/GamePlayer'
import { DEFAULT_KEYS } from '../src/input/buttons'
import { listenToButtons } from '../src/input/held-buttons'

type Answering = (url: string) => Promise<Response>

const never: Answering = () => new Promise(() => {})
let isPhone = false
let answering = never
let restoreGlobals: Array<() => void> = []
let root: Root
let errors: string[]

function swapGlobal(name: string, value: unknown): void {
  const before = Object.getOwnPropertyDescriptor(globalThis, name)

  Object.defineProperty(globalThis, name, { value, configurable: true, writable: true })

  restoreGlobals.push(() => {
    if (before) {
      Object.defineProperty(globalThis, name, before)
    } else {
      Reflect.deleteProperty(globalThis, name)
    }
  })
}

class IdleWorker extends EventTarget {
  postMessage = () => {}
  terminate = () => {}
}

beforeAll(() => {
  GlobalRegistrator.register({ url: 'http://site.test/' })
})

afterAll(async () => {
  await GlobalRegistrator.unregister()
})

beforeEach(() => {
  isPhone = false
  answering = never
  errors = []
  swapGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  swapGlobal('Worker', IdleWorker)
  swapGlobal('fetch', (url: string) => answering(url))
  swapGlobal('matchMedia', () => ({ matches: isPhone }))

  swapGlobal(
    'IntersectionObserver',
    class {
      observe = () => {}
      disconnect = () => {}
    },
  )

  document.body.innerHTML = '<div id="root"></div><p id="elsewhere"></p>'
  root = createRoot(find('#root'))
})

afterEach(() => {
  act(() => root.unmount())

  for (const restore of restoreGlobals.reverse()) {
    restore()
  }

  restoreGlobals = []
})

function find(selector: string): HTMLElement {
  const found = document.querySelector(selector)

  if (!(found instanceof HTMLElement)) {
    throw new Error(`the page has no ${selector}`)
  }

  return found
}

// each test has its own address, as a page keeps one game for each
function show(gameUrl: string, children?: ReactNode): void {
  act(() => {
    root.render(
      <GamePlayer gameUrl={gameUrl} combo="sword-dlight-sair" onError={({ message }) => errors.push(message)}>
        {children}
      </GamePlayer>,
    )
  })
}

const stateNow = () => find('.btg').dataset.state

async function click(selector: string): Promise<void> {
  await act(async () => {
    find(selector).dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))
    find(selector).focus()
    find(selector).dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }))
    await Bun.sleep(0)
  })
}

test('a click plays, and a click elsewhere or escape gives the keys back', async () => {
  show(
    'http://game.test/leaving/',
    <button type="button" id="own">
      Hammer
    </button>,
  )

  expect(stateNow()).toBe('watching')

  await click('.btg-picture')
  expect(stateNow()).toBe('loading')

  await click('#own')
  expect(stateNow()).toBe('loading')
  expect(document.activeElement).toBe(document.body)

  await click('#elsewhere')
  expect(stateNow()).toBe('watching')

  await click('.btg-picture')

  act(() => {
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape' }))
  })

  expect(stateNow()).toBe('watching')
})

test('a phone only watches', async () => {
  isPhone = true
  show('http://game.test/phone/')
  await click('.btg-picture')

  expect(stateNow()).toBe('watching')
})

test('a game that is not there says so and can be tried again', async () => {
  answering = () => Promise.resolve(new Response(null, { status: 404 }))
  show('http://game.test/gone/')
  await click('.btg-picture')

  expect(stateNow()).toBe('failed')
  expect(find('.btg-caption').textContent).toContain("The game didn't load, click to try again")
  expect(errors[0]).toContain('load http://game.test/gone/')

  answering = never
  await click('.btg-picture')
  expect(stateNow()).toBe('loading')
})

test('the keys held become the buttons of the game', () => {
  const press = (type: 'keydown' | 'keyup', code: string, init: KeyboardEventInit = {}) => {
    const event = new KeyboardEvent(type, { code, cancelable: true, ...init })

    window.dispatchEvent(event)

    return event
  }

  swapGlobal('navigator', { getGamepads: mock(() => []) })

  const settings = { keys: DEFAULT_KEYS, isNeutralFirst: true }
  const buttons = listenToButtons(() => settings)

  // a tap between two pictures counts for one
  press('keydown', 'KeyJ')
  press('keyup', 'KeyJ')
  expect(buttons.take()).toEqual({ buttons: ['light'], isNeutralFirst: true })
  expect(buttons.take().buttons).toEqual([])

  press('keydown', 'KeyW')
  press('keydown', 'ArrowRight')
  expect(new Set(buttons.take().buttons)).toEqual(new Set(['up', 'right']))

  settings.isNeutralFirst = false
  expect(buttons.take().isNeutralFirst).toBe(false)

  // a key keeps the button it was pressed for when the keys change under it
  settings.keys = { ...DEFAULT_KEYS, up: 'KeyT' }
  press('keyup', 'KeyW')
  press('keyup', 'ArrowRight')
  expect(buttons.take().buttons).toEqual([])

  // the browser keeps its own shortcuts
  expect(press('keydown', 'KeyD', { metaKey: true }).defaultPrevented).toBe(false)
  expect(press('keydown', 'KeyD').defaultPrevented).toBe(true)

  window.dispatchEvent(new Event('blur'))
  buttons.take()
  expect(buttons.take().buttons).toEqual([])

  buttons.stop()
  press('keydown', 'KeyJ')
  expect(buttons.take().buttons).toEqual([])
})

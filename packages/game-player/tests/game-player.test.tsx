import { afterAll, afterEach, beforeAll, beforeEach, expect, spyOn, test } from 'bun:test'
import { GlobalRegistrator } from '@happy-dom/global-registrator'
import type { ReactNode } from 'react'
import { act } from 'react'
import { createPortal } from 'react-dom'
import type { Root } from 'react-dom/client'
import { createRoot, hydrateRoot } from 'react-dom/client'
import { renderToString } from 'react-dom/server'
import { GamePlayer } from '../src/GamePlayer'
import { createLookReader } from '../src/picture/match-of-look'
import { gamesOnPage } from '../src/player/game-on-page'
import { FakeWorker } from './support/fake-worker'
import { lookAt } from './support/look'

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

let workers: FakeWorker[] = []
let comeIntoView: () => void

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
  workers = []
  swapGlobal('IS_REACT_ACT_ENVIRONMENT', true)

  swapGlobal(
    'Worker',
    class extends FakeWorker {
      constructor() {
        super()
        workers.push(this)
      }
    },
  )

  swapGlobal('fetch', (url: string) => answering(url))
  swapGlobal('matchMedia', () => ({ matches: isPhone }))

  swapGlobal(
    'IntersectionObserver',
    class {
      observe = () => {}
      disconnect = () => {}

      constructor(see: (entries: Array<{ isIntersecting: boolean }>) => void) {
        comeIntoView = () => see([{ isIntersecting: true }])
      }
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

test('the keys and the button name the moves as players write them', async () => {
  const names = {
    cameraBounds: { x: 0, y: 0, width: 9, height: 9 },
    animations: [],
    objectAnimations: [],
    objectLooks: [],
    bytes: {},
  }

  const art = {
    art: { drawPlayer: () => true, loadAnimations: async () => {} },
    reader: createLookReader(names, []),
    loadMatches: async () => {},
    loadWeapon: async () => {},
    loadRest: async () => {},
  }

  const inputs = ['dlight', 'jump', 'gravity cancel', 'sair']
  const page = gamesOnPage.join('http://game.test/names/')
  const join = spyOn(gamesOnPage, 'join').mockReturnValue({ ...page, art: async () => art })

  answering = async () =>
    Response.json({
      id: 'one',
      weapon: 'Sword',
      damage: 0,
      inputs,
      moves: [],
      trueAt: [],
      presses: [],
      looks: [lookAt({ step: 1 })],
    })

  show('http://game.test/names/')

  await act(async () => {
    comeIntoView()
    await Bun.sleep(5)
  })

  join.mockRestore()

  const named = [...document.querySelectorAll('.btg-input > span')].map((name) => name.textContent)

  expect(named).toEqual(['dLight', 'jump', 'GC', 'sAir'])
  expect(find('.btg-picture').getAttribute('aria-label')).toBe('Play dLight, jump, GC, sAir')
})

test('the ring fills with the game', async () => {
  const answerPercent = (percent: number) =>
    act(async () => {
      workers.at(-1)?.answer({ kind: 'loading', percent })
      await Bun.sleep(60)
    })

  const leftToFill = () => Number(document.querySelector<SVGElement>('.btg-mark-arc')?.style.strokeDashoffset)

  show('http://game.test/loading/')
  comeIntoView()
  await click('.btg-picture')
  expect(leftToFill()).toBe(100)

  await answerPercent(40)
  expect(leftToFill()).toBe(66)

  await answerPercent(100)
  expect(leftToFill()).toBe(0)

  await click('#elsewhere')
  expect(leftToFill()).toBe(100)
})

test('a text field among the controls keeps its focus and its letters', async () => {
  show('http://game.test/typing/', <input id="own" />)
  await click('.btg-picture')
  await click('#own')

  const event = new KeyboardEvent('keydown', { code: 'KeyD', bubbles: true, cancelable: true })

  act(() => {
    find('#own').dispatchEvent(event)
  })

  expect(document.activeElement).toBe(find('#own'))
  expect(event.defaultPrevented).toBe(false)
  expect(stateNow()).toBe('loading')
})

test('a menu of the controls is inside, wherever it is on the page', async () => {
  show(
    'http://game.test/portal/',
    createPortal(
      <button type="button" id="menu">
        Hammer
      </button>,
      find('#elsewhere'),
    ),
  )

  await click('.btg-picture')
  await click('#menu')
  expect(stateNow()).toBe('loading')

  await click('#elsewhere')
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
  expect(errors).toEqual([expect.stringContaining('load http://game.test/gone/')])

  answering = never
  await click('.btg-picture')
  expect(stateNow()).toBe('loading')
})

// what a visitor did while only the server's page was there, and then its script
async function startAfter(gameUrl: string, visit: () => void): Promise<void> {
  const player = <GamePlayer gameUrl={gameUrl} combo="sword-dlight-sair" />

  act(() => root.unmount())
  find('#root').innerHTML = renderToString(player)
  visit()

  await act(async () => {
    root = hydrateRoot(find('#root'), player)
    await Bun.sleep(0)
  })
}

// happy-dom shows the focus of a click too, which browsers don't
function clickEarly(): void {
  const picture = find('.btg-picture')
  const matches = picture.matches.bind(picture)

  Object.defineProperty(picture, 'matches', {
    value: (selector: string) => selector !== ':focus-visible' && matches(selector),
  })

  picture.focus()
}

test('a click from before the script was there plays, and leaves the keys to the game', async () => {
  await startAfter('http://game.test/early-click/', clickEarly)

  expect(stateNow()).toBe('loading')
  expect(document.activeElement).toBe(document.body)
})

// happy-dom gives any button the focus, safari only gives a clicked one the focus when it has a tabindex
test('the picture on the page from the server can take the focus of a click', () => {
  const page = document.createElement('div')

  page.innerHTML = renderToString(<GamePlayer gameUrl="http://game.test/server/" combo="sword-dlight-sair" />)

  expect(page.querySelector('.btg-picture')?.getAttribute('tabindex')).toBe('0')
})

test('only a click on the picture plays before the script was there', async () => {
  await startAfter('http://game.test/early-nothing/', () => {})
  expect(stateNow()).toBe('watching')

  await startAfter('http://game.test/early-tab/', () => find('.btg-picture').focus())
  expect(stateNow()).toBe('watching')
  expect(document.activeElement).toBe(find('.btg-picture'))

  await startAfter('http://game.test/early-elsewhere/', () => {
    clickEarly()
    find('.btg-picture').blur()
  })

  expect(stateNow()).toBe('watching')
})

test('an early click on a phone plays nothing', async () => {
  isPhone = true
  await startAfter('http://game.test/early-phone/', clickEarly)

  expect(stateNow()).toBe('watching')
})

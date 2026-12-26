import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, spyOn, test } from 'bun:test'
import { GlobalRegistrator } from '@happy-dom/global-registrator'
import type { ReactNode } from 'react'
import { act } from 'react'
import { createPortal } from 'react-dom'
import type { Root } from 'react-dom/client'
import { createRoot, hydrateRoot } from 'react-dom/client'
import { renderToString } from 'react-dom/server'
import { GamePlayer } from '../src/GamePlayer'
import type { GameArt } from '../src/picture/game-art'
import { createLookReader } from '../src/picture/match-of-look'
import { gamesOnPage } from '../src/player/game-on-page'
import { FakeWorker } from './support/fake-worker'
import { lookAt } from './support/look'

type Answering = (url: string) => Promise<Response>

const firstCombo = 'sword-dlight-sair'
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
  Object.defineProperty(navigator, 'getGamepads', { value: () => [], configurable: true })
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
function show(gameUrl: string, children?: ReactNode, combo = firstCombo): void {
  act(() => {
    root.render(
      <GamePlayer gameUrl={gameUrl} combo={combo} onError={({ message }) => errors.push(message)}>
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

const noNames = {
  cameraBounds: { x: 0, y: 0, width: 9, height: 9 },
  animations: [],
  objectAnimations: [],
  objectLooks: [],
  bytes: {},
}

const noArt: GameArt = {
  art: { drawPlayer: () => true, loadAnimations: async () => {} },
  reader: createLookReader(noNames, []),
  loadMatches: async () => {},
  loadWeapon: async () => {},
  loadRest: async () => {},
}

// the address has these combos, by their id, and art that is in at once
function serveCombos(gameUrl: string, inputsById: Record<string, string[]>, trueAt: number[] = []): void {
  const page = gamesOnPage.join(gameUrl)
  const join = spyOn(gamesOnPage, 'join').mockImplementation(() => ({ ...page, art: async () => noArt }))

  restoreGlobals.push(() => join.mockRestore())

  answering = async (url) => {
    const id = url.replaceAll(/^.*\/|\.json$/g, '')

    return Response.json({
      id,
      weapon: 'Sword',
      damage: 0,
      inputs: inputsById[id] ?? [],
      moves: [],
      trueAt,
      presses: [],
      looks: [lookAt({ step: 1 })],
    })
  }
}

const settle = () => act(() => Bun.sleep(5))

const lookIn = async () => {
  act(() => comeIntoView())
  await settle()
}

const namedInputs = () => [...document.querySelectorAll('.btg-input > span')].map((name) => name.textContent)

test('the keys and the button name the moves as players write them', async () => {
  const gameUrl = 'http://game.test/names/'

  serveCombos(gameUrl, { [firstCombo]: ['dlight', 'jump', 'gravity cancel', 'sair'] })
  show(gameUrl)
  await lookIn()

  expect(namedInputs()).toEqual(['dLight', 'jump', 'GC', 'sAir'])
  expect(find('.btg-picture').getAttribute('aria-label')).toBe('Play dLight, jump, GC, sAir')
})

test('the damages a combo is true at go with it when free play is picked', async () => {
  const gameUrl = 'http://game.test/damages/'
  const damages = () => document.querySelector('.btg-aside')?.textContent

  serveCombos(gameUrl, { [firstCombo]: ['dlight', 'sair'] }, [0, 60])
  show(gameUrl)
  await lookIn()
  expect(damages()).toBe('true at 0–60%')

  act(() => root.render(<GamePlayer gameUrl={gameUrl} />))
  expect(damages()).toBeUndefined()
  expect(namedInputs()).toEqual([])
})

describe('another combo', () => {
  let gameUrl = 'http://game.test/next/'
  const worker = () => workers.at(-1)
  const answerReady = () => act(async () => worker()?.answer({ kind: 'ready' }))
  const showNext = () => show(gameUrl, undefined, 'next')

  beforeEach(() => {
    gameUrl += 'next/'
    serveCombos(gameUrl, { [firstCombo]: ['dlight', 'sair'], next: ['dlight', 'slight'] })
    show(gameUrl)
  })

  async function startPlaying(): Promise<void> {
    await lookIn()
    await click('.btg-picture')
    await settle()
    await answerReady()
    expect(stateNow()).toBe('playing')
  }

  test('goes on playing with the same game, without a click', async () => {
    await startPlaying()
    showNext()
    expect(stateNow()).toBe('loading')

    await settle()
    expect(stateNow()).toBe('playing')
    expect(namedInputs()).toEqual(['dLight', 'sLight'])
    expect(workers).toHaveLength(1)

    expect(
      worker()
        ?.kinds()
        .filter((kind) => kind !== 'picture'),
    ).toEqual(['open', 'setup', 'setup'])
  })

  test('can be left with escape as well', async () => {
    await startPlaying()
    showNext()
    await settle()

    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape' }))
    })

    expect(stateNow()).toBe('watching')
  })

  test('is what the game starts with when it was still loading', async () => {
    await lookIn()
    await click('.btg-picture')
    await settle()
    showNext()
    await settle()
    expect(stateNow()).toBe('loading')

    await answerReady()
    expect(stateNow()).toBe('playing')
    expect(worker()?.kinds()).toEqual(['open', 'setup'])
  })

  test('is only watched when the one before was', async () => {
    await lookIn()
    showNext()
    // the old picture is still there, and what it shows is named until the next one is in
    expect(namedInputs()).toEqual(['dLight', 'sAir'])

    await lookIn()
    expect(namedInputs()).toEqual(['dLight', 'sLight'])
    expect(stateNow()).toBe('watching')
    expect(workers).toHaveLength(0)
  })

  test('is named once its art is in, as the picture before stays until then', async () => {
    const art = Promise.withResolvers<void>()
    const loadMatches = spyOn(noArt, 'loadMatches').mockReturnValue(art.promise)

    restoreGlobals.push(() => loadMatches.mockRestore())
    await lookIn()
    expect(namedInputs()).toEqual(['dLight', 'sAir'])

    showNext()
    await lookIn()
    expect(namedInputs()).toEqual(['dLight', 'sAir'])

    art.resolve()
    await settle()
    expect(namedInputs()).toEqual(['dLight', 'sLight'])
  })

  test('says it when it does not load, and a click tries again', async () => {
    const answer = answering

    await lookIn()
    answering = async () => new Response(null, { status: 503 })
    showNext()
    await lookIn()
    expect(stateNow()).toBe('failed')
    expect(find('.btg-caption').textContent).toContain("The game didn't load, click to try again")

    answering = answer
    isPhone = true
    await click('.btg-picture')
    await settle()
    expect(stateNow()).toBe('watching')
    expect(namedInputs()).toEqual(['dLight', 'sLight'])
  })

  test('of another game waits for a click of its own', async () => {
    await startPlaying()
    show(`${gameUrl}other/`, undefined, 'next')
    await lookIn()

    expect(stateNow()).toBe('watching')
  })

  test('is only watched after they left the one before', async () => {
    await startPlaying()
    await click('#elsewhere')
    showNext()
    await lookIn()

    expect(stateNow()).toBe('watching')
  })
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

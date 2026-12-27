import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, mock, spyOn, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { gunzipSync } from 'node:zlib'
import type { MatchDetailContract } from '@brawltome/contracts'
import type { ReplayTimelineInput } from '@brawltome/replay-core'
import { GlobalRegistrator } from '@happy-dom/global-registrator'
import { createMemoryHistory, createRouter, RouterContextProvider } from '@tanstack/react-router'
import { act } from 'react'
import type { Root } from 'react-dom/client'
import { createRoot } from 'react-dom/client'
import { MatchByKind } from '../src/components/match/MatchByKind'
import { routeTree } from '../src/routeTree.gen'
import { matchDetailOf } from './match-fixtures'

type Art = MatchDetailContract['art']

// a real ranked match as the replay api answers it, the one the viewer's demo plays
const demoReplay = resolve(import.meta.dir, '../../../packages/replay-viewer/demo/public/duel.replay.json.gz')
const demo: { timeline: ReplayTimelineInput } = JSON.parse(gunzipSync(readFileSync(demoReplay)).toString('utf8'))
const readyArt: Art = { state: 'ready', manifestUrl: 'https://art.test/m.json', baseUrl: 'https://art.test/' }
const match = matchDetailOf('duel-a', readyArt)

const swappedGlobals = [
  'fetch',
  'requestAnimationFrame',
  'cancelAnimationFrame',
  'IS_REACT_ACT_ENVIRONMENT',
  'IntersectionObserver',
] as const

let globalsBefore: Map<string, PropertyDescriptor | undefined>
let root: Root
let container: HTMLElement
let timelineAnswer: () => Response | Promise<Response>
let artAnswer: () => Promise<Response>

// the art never arrives, so the viewer waits on its first frame
const neverAnswers = () => new Promise<Response>(() => {})

beforeEach(() => {
  artAnswer = neverAnswers
})

beforeAll(async () => {
  globalsBefore = new Map(swappedGlobals.map((name) => [name, Object.getOwnPropertyDescriptor(globalThis, name)]))

  GlobalRegistrator.register()

  const answer = async (url: string) => (String(url).includes('/timeline/') ? timelineAnswer() : artAnswer())

  Object.assign(globalThis, {
    IS_REACT_ACT_ENVIRONMENT: true,
    fetch: answer,
    requestAnimationFrame: () => 0,
    cancelAnimationFrame: () => undefined,
  })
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

afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
})

async function open(
  shown: MatchDetailContract,
  timeline: Partial<ReplayTimelineInput> = {},
  answer: typeof timelineAnswer = () => Response.json({ ...demo.timeline, ...timeline }),
): Promise<void> {
  const router = createRouter({ routeTree, history: createMemoryHistory() })

  timelineAnswer = answer
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)

  await act(async () => {
    root.render(
      <RouterContextProvider router={router}>
        <MatchByKind match={shown} />
      </RouterContextProvider>,
    )

    await Bun.sleep(20)
  })
}

const hasSection = (id: string) => container.querySelector(`section[aria-labelledby="${id}"]`) !== null
const seekLine = () => container.querySelector('[aria-label="Seek"]')

const buttonOf = (text: string) =>
  [...container.querySelectorAll('button')].find((button) => button.textContent?.includes(text))

// the button that leads back to the mark that was pressed. a reason of the dodges is called "Back to the stage"
const wayBack = () =>
  [...container.querySelectorAll('button')].find((button) => /^Back to .*Esc$/.test(button.textContent ?? ''))

// the opening the list is on
const currentRow = () =>
  container.querySelector('section[aria-label="Openings"] [aria-current="true"]')?.getAttribute('data-moment')

const koMarks = () => [...container.querySelectorAll<HTMLButtonElement>('[role="toolbar"][aria-label="KOs"] button')]

const labelOf = (element: Element | null | undefined) => element?.getAttribute('aria-label')

const stocksSection = () => container.querySelector('section[data-title="Stocks"]')

const openingsOf = (part: ParentNode | null | undefined) =>
  [...(part?.querySelectorAll<HTMLButtonElement>('[data-set] button') ?? [])].filter((mark) =>
    /^\d+:\d\d/.test(labelOf(mark) ?? ''),
  )

const tab = (name: string) =>
  [...container.querySelectorAll<HTMLButtonElement>('aside button[aria-pressed]')].find(
    ({ textContent }) => textContent === name,
  )

const reviewPanel = () => container.querySelector('section[aria-label="Review"]')
const press = (button: HTMLElement | null | undefined) => act(async () => button?.click())

// the match has two players and opens on the one who lost it
const pickOther = () => press(container.querySelector<HTMLElement>('.sticky button[aria-pressed="false"]'))

const pressKey = (key: string) =>
  act(async () => document.body.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true })))

// the title of the bar at the foot of a phone, which says the same as the picture
const watched = () => container.querySelector('aside p.truncate')?.textContent ?? null

describe('the match page', () => {
  test('plays the replay with the damage and KOs as its only seek line', async () => {
    await open(match)

    expect(container.querySelector('.btv canvas')).not.toBeNull()
    expect(container.querySelectorAll('[role="slider"]')).toHaveLength(1)
    expect(container.querySelector('.btv-controls [aria-label="Seek"]')).not.toBeNull()
  })

  test('lists every opening beside it, and only the KOs when asked', async () => {
    await open(match)

    const rows = () => container.querySelectorAll('[data-moment]')
    const kosOnly = [...container.querySelectorAll('button')].find((button) => button.textContent === 'KOs')

    expect(rows()).toHaveLength(48)

    await act(async () => kosOnly?.click())
    expect(rows()).toHaveLength(4)
  })

  test('searches the openings: a pointer picks a weapon, then one of its moves', async () => {
    await open(match)

    const field = container.querySelector<HTMLInputElement>('[aria-label="Search openings"]')
    const options = () => [...container.querySelectorAll<HTMLElement>('#openings-search [role="option"]')]
    const rows = () => container.querySelectorAll('[data-moment]').length

    // a real press counts its clicks, and one by key doesn't
    const press = (option: HTMLElement) =>
      act(async () => option.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 })))

    await act(async () => field?.focus())
    const [weapon] = options()
    const found = Number(labelOf(weapon)?.split(', ')[1])

    await press(weapon)
    expect(rows()).toBe(found)

    // the menu stays for the weapon's moves, and closes on one
    const move = options().find((option) => option.closest('[aria-label="Moves"]'))

    expect(move).toBeDefined()
    await press(move as HTMLElement)
    expect(options()).toEqual([])
    expect(rows()).toBeLessThanOrEqual(found)
    expect(rows()).toBeGreaterThan(0)

    await act(async () => container.querySelector<HTMLElement>('button[aria-label^="Remove "]')?.click())
    expect(rows()).toBe(48)
  })

  test('searches the openings by key, and leaves no menu behind', async () => {
    await open(match)

    const field = container.querySelector<HTMLInputElement>('[aria-label="Search openings"]') as HTMLInputElement
    const menu = () => container.querySelector('#openings-search')
    const removes = () => container.querySelectorAll<HTMLElement>('button[aria-label^="Remove "]')

    const press = (key: string, on: Element = field) =>
      act(async () => on.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })))

    await press('/', document.body)
    expect(document.activeElement).toBe(field)
    expect(menu()).not.toBeNull()

    // the first weapon, whose moves show in the menu that stays
    await press('ArrowDown')
    await press('Enter')
    expect(removes()).toHaveLength(1)
    expect(menu()).not.toBeNull()

    // taking it off from its own button leaves the keys in the field
    await act(async () => {
      removes()[0].focus()
      removes()[0].click()
    })

    expect(removes()).toHaveLength(0)
    expect(document.activeElement).toBe(field)

    await press('ArrowDown')
    await press('Enter')
    await press('Backspace')
    expect(removes()).toHaveLength(0)

    await press('Escape')
    expect(menu()).toBeNull()

    // a press anywhere else closes it, whatever has the focus
    await press('/', document.body)
    expect(menu()).not.toBeNull()
    await act(async () => document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })))
    expect(menu()).toBeNull()
  })

  test('plays a replay from before casts, hitboxes and the stage were recorded', async () => {
    await open(match, { casts: null, hitboxes: null, hurtboxes: null, launches: null, motion: null, stage: null })

    expect(container.querySelector('.btv canvas')).not.toBeNull()
    expect(hasSection('stocks')).toBe(true)
  })

  test('opens on the openings, and the review goes from stop to stop to its end', async () => {
    await open(match)

    expect(tab('Openings')?.getAttribute('aria-pressed')).toBe('true')
    expect(reviewPanel()).toBeNull()

    await press(tab('Review'))

    const stops = () => [...(reviewPanel()?.querySelectorAll('[data-moment]') ?? [])]
    const current = () => stops().findIndex((stop) => stop.getAttribute('aria-current') === 'true')
    const count = stops().length

    expect(count).toBeGreaterThan(2)
    expect(current()).toBe(-1)

    await press(buttonOf('Start review'))
    expect(current()).toBe(0)

    for (let stop = 1; stop < count; stop += 1) {
      await press(buttonOf('Next'))
      expect(current()).toBe(stop)
    }

    await press(buttonOf('Done'))
    expect(current()).toBe(-1)
  })

  test('says what was asked for last, whichever part of the page that was', async () => {
    await open(match)

    const opening = () => container.querySelector<HTMLButtonElement>('section[aria-label="Openings"] [data-moment]')

    await press(openingsOf(stocksSection())[0])
    expect(watched()).toMatch(/^Stock 1/)

    await press(opening())
    expect(currentRow()).toBe('0')
    expect(watched()).toBeNull()

    await press(tab('Review'))
    await press(buttonOf('Start review'))
    expect(watched()).toMatch(/^Hardest hits/)

    await press(koMarks()[0])
    expect(watched()).toBeNull()

    // the review goes on from where it was
    await press(reviewPanel()?.querySelector<HTMLElement>('button.w-full'))
    expect(watched()).toMatch(/^Hardest hits2\//)

    await press(openingsOf(stocksSection())[0])
    await press(buttonOf('Back to stocks'))
    expect(watched()).toBeNull()

    await pressKey('r')
    expect(watched()).toBeNull()
  })

  test('says it inside the viewer in fullscreen, and leaves that on the way back to the mark', async () => {
    await open(match)
    await press(openingsOf(stocksSection())[0])

    const viewer = container.querySelector('.btv')
    const leave = mock(async () => {})

    Object.defineProperty(document, 'fullscreenElement', { value: viewer, configurable: true })
    document.exitFullscreen = leave
    await act(async () => document.dispatchEvent(new Event('fullscreenchange')))

    const back = [...(viewer?.querySelectorAll('button') ?? [])].find(
      ({ textContent }) => textContent === 'Back to stocks',
    )

    await press(back)
    Reflect.deleteProperty(document, 'fullscreenElement')
    expect(leave).toHaveBeenCalledTimes(1)
  })

  test('has nothing left to say of a review that was closed', async () => {
    await open(match)
    await press(tab('Review'))
    await press(buttonOf('Start review'))
    await press(buttonOf('Close'))
    await press(tab('Openings'))

    expect(buttonOf('Close')).toBeUndefined()

    const reviewed = Number(currentRow())

    await pressKey('r')
    expect(Number(currentRow())).toBe(reviewed)

    await pressKey('n')
    expect(Number(currentRow())).toBe(reviewed + 1)
    expect(watched()).toBeNull()
  })

  test('leaves the review with its player, and nothing else that is watched', async () => {
    await open(match)
    await press(tab('Review'))
    await press(buttonOf('Start review'))
    await press(reviewPanel()?.querySelector<HTMLElement>('button[aria-pressed="false"]'))
    expect(watched()).toBeNull()

    await press(tab('Openings'))

    const reviewed = Number(currentRow())

    await pressKey('n')
    expect(Number(currentRow())).toBe(reviewed + 1)
    expect(watched()).toBeNull()

    await press(openingsOf(stocksSection())[0])
    await press(container.querySelector<HTMLElement>('.sticky button[aria-pressed="false"]'))
    expect(watched()).toMatch(/^Stock 1/)
  })

  test('brings the replay back into view before it plays an opening, a stop or the next one', async () => {
    const scroll = spyOn(window, 'scrollTo').mockImplementation(() => {})

    await open(match)
    await press(tab('Review'))

    const stage = container.querySelector('.btv')?.closest('.relative.min-w-0') as HTMLElement

    // a third of it is on the screen
    const place = spyOn(stage, 'getBoundingClientRect')

    place.mockReturnValue({ top: -400, bottom: 200, height: 600 } as DOMRect)

    await press(buttonOf('Start review'))
    expect(scroll).toHaveBeenCalledTimes(1)

    await press(tab('Openings'))
    await press(container.querySelector<HTMLElement>('section[aria-label="Openings"] [data-moment]'))
    expect(scroll).toHaveBeenCalledTimes(2)

    await pressKey('n')
    expect(scroll).toHaveBeenCalledTimes(3)

    await pressKey('r')
    expect(scroll).toHaveBeenCalledTimes(4)

    // nothing comes after the last one
    const last = [...container.querySelectorAll<HTMLElement>('section[aria-label="Openings"] [data-moment]')].at(-1)

    await press(last)
    expect(scroll).toHaveBeenCalledTimes(5)
    await pressKey('n')
    expect(scroll).toHaveBeenCalledTimes(5)

    place.mockReturnValue({ top: 0, bottom: 600, height: 600 } as DOMRect)
    await pressKey('p')
    expect(scroll).toHaveBeenCalledTimes(5)
    scroll.mockRestore()
  })

  test('drops a stop the page was still scrolling up for when the player is switched', async () => {
    const scroll = spyOn(window, 'scrollTo').mockImplementation(() => {})

    await open(match)
    await press(tab('Review'))

    const stage = container.querySelector('.btv')?.closest('.relative.min-w-0') as HTMLElement
    const place = spyOn(stage, 'getBoundingClientRect')

    place.mockReturnValue({ top: -700, bottom: -100, height: 600 } as DOMRect)
    await press(buttonOf('Start review'))
    await press(reviewPanel()?.querySelector<HTMLElement>('button[aria-pressed="false"]'))

    place.mockReturnValue({ top: 0, bottom: 600, height: 600 } as DOMRect)
    await act(async () => window.dispatchEvent(new Event('scroll')))
    expect(seekLine()?.getAttribute('aria-valuenow')).toBe('0')

    scroll.mockRestore()
  })

  test('keeps the times of a pinned habit lit when the replay arrives', async () => {
    let arrive: (response: Response) => void = () => {}

    await open(
      match,
      {},
      () =>
        new Promise<Response>((resolve) => {
          arrive = resolve
        }),
    )

    const lit = () => openingsOf(stocksSection()).filter(({ className }) => !className.includes('opacity-20')).length

    await press(stocksSection()?.querySelector<HTMLElement>('button[aria-pressed]'))

    const litBefore = lit()

    expect(litBefore).toBeGreaterThan(0)
    expect(litBefore).toBeLessThan(openingsOf(stocksSection()).length)

    await act(async () => {
      arrive(Response.json(demo.timeline))
      await Bun.sleep(20)
    })

    expect(openingsOf(stocksSection()).some((mark) => mark.disabled)).toBe(false)
    expect(lit()).toBe(litBefore)
  })

  test('has one picked player, whether they are picked in the review or over the sections', async () => {
    await open(match)
    await press(tab('Review'))

    const pressedIn = (part: Element | null | undefined) =>
      part?.querySelector('button[aria-pressed="true"]')?.textContent

    const bar = () => container.querySelector('.sticky button[aria-pressed]')?.closest('.sticky')
    const opened = pressedIn(bar())

    expect(pressedIn(reviewPanel())).toBe(opened)

    await press(reviewPanel()?.querySelector<HTMLElement>('button[aria-pressed="false"]'))
    expect(pressedIn(bar())).not.toBe(opened)
    expect(pressedIn(bar())).toBe(pressedIn(reviewPanel()))

    await pickOther()
    expect(pressedIn(reviewPanel())).toBe(opened)
  })

  test('draws every stock of the picked player as the openings that took it', async () => {
    await open(match)

    const stocks = stocksSection()?.querySelectorAll('[data-set^="Stock "]') ?? []

    // the loser's, all of them gone
    expect(stocks).toHaveLength(3)
    expect([...stocks].every((stock) => openingsOf(stock.parentElement).length > 0)).toBe(true)
    expect(stocksSection()?.textContent).not.toContain('Survived')

    await press(container.querySelector<HTMLElement>('.sticky button[aria-pressed="false"]'))
    expect(stocksSection()?.textContent).toContain('Survived')
  })

  test('lights the hits of a move the player took most, and not the strings they are in', async () => {
    await open(match)

    const habit = [...(stocksSection()?.querySelectorAll<HTMLElement>('button[aria-pressed]') ?? [])].find(
      ({ textContent }) => textContent?.includes('Hit most by'),
    )

    const [, times, damage] = habit?.textContent?.match(/^(\d+)×.*?(\d+) damage/) ?? []

    await press(habit)

    const lit = openingsOf(stocksSection())
      .flatMap((piece) => [...piece.querySelectorAll<HTMLElement>(':scope > span[style]')])
      .filter(({ className }) => !className.includes('opacity-20'))

    const total = lit.reduce((sum, hit) => sum + Number(hit.style.flexGrow), 0)

    expect(lit).toHaveLength(Number(times))
    expect(Math.round(total)).toBe(Number(damage))
  })

  test('shows what is read from the openings while the replay loads', async () => {
    await open(match, {}, neverAnswers)

    expect(openingsOf(stocksSection()).length).toBeGreaterThan(0)
    expect(openingsOf(stocksSection()).every((mark) => mark.disabled)).toBe(true)
    // the line shows its KOs and seeks nothing
    expect(seekLine()).toBeNull()
    expect(koMarks()).toHaveLength(4)
    expect(koMarks().every((mark) => mark.disabled)).toBe(true)
  })

  test('has a picture of every KO in the list', async () => {
    await open(match)

    const kos = match.insights?.insights.knockouts ?? []

    expect(kos.length).toBeGreaterThan(0)
    expect(container.querySelectorAll('aside canvas[aria-label^="KO at"]')).toHaveLength(kos.length)
  })

  test('keeps the page round a replay that cannot be played, with nothing to press that plays', async () => {
    await open({ ...match, isRanked: false, queue: 'custom', timelinePath: null })

    expect(container.textContent).toContain("This match can't be played back.")
    expect(container.textContent).toContain('Player A')
    expect(hasSection('stocks')).toBe(true)

    // there is no line, and the list says what happened and plays nothing
    expect(seekLine()).toBeNull()
    expect(koMarks()).toEqual([])
    expect(container.querySelector('button[data-moment]')).toBeNull()
    expect(container.querySelector('section[aria-label="Openings"] [role="group"]')).not.toBeNull()
    expect(container.querySelector('.btv button:not(:disabled)')).toBeNull()
    expect(container.querySelector('canvas')).toBeNull()
  })

  test('plays on with the portraits when the art fails to load, and draws its pictures with them', async () => {
    const report = spyOn(globalThis, 'reportError').mockImplementation(() => {})

    const hover = () =>
      act(async () => {
        seekLine()?.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, clientX: 0 }))
      })

    artAnswer = async () => new Response('', { status: 404 })
    await open(match)
    await hover()
    report.mockRestore()

    expect(container.textContent).toContain("Legends didn't load")
    expect(seekLine()?.querySelector('canvas')).not.toBeNull()
    expect(container.querySelector<HTMLElement>('.btv-controls .btv-raised')).not.toBeNull()
  })

  test('says so while the legends are drawn, and when that failed', async () => {
    // no map file and no portraits: the match plays without waiting for them
    artAnswer = async () => new Response('', { status: 404 })

    await open({ ...match, art: { state: 'queued', manifestUrl: null, baseUrl: null } })
    expect(container.textContent).toContain('Drawing legends')

    await act(async () => root.unmount())
    container.remove()

    await open({ ...match, art: { state: 'failed', manifestUrl: null, baseUrl: null } })
    expect(container.textContent).toContain("Legends couldn't be drawn")
  })

  test('plays the clip of a pressed mark, steps through its others and leads back', async () => {
    await open(match)

    const place = () => container.querySelector('.numeric.ml-2')?.textContent

    await press(openingsOf(stocksSection())[0])
    expect(container.textContent).toContain('Back to stocks')
    expect(place()).toMatch(/^1\/\d+$/)

    await press(buttonOf('Next'))
    expect(place()).toMatch(/^2\//)

    await press(buttonOf('Previous'))
    await press(buttonOf('Previous'))
    expect(place()).toMatch(/^(\d+)\/\1$/)

    expect(wayBack()).toBeDefined()

    await press(buttonOf('Back to stocks'))
    expect(wayBack()).toBeUndefined()
  })

  test('plays a KO from its mark on the timeline, which needs no way back', async () => {
    await open(match)

    expect(koMarks()).toHaveLength(4)

    await act(async () => koMarks()[0]?.click())
    expect(Number(seekLine()?.getAttribute('aria-valuenow'))).toBeGreaterThan(0)
    expect(wayBack()).toBeUndefined()
  })

  test('plays a clip while the match is still being drawn', async () => {
    await open({ ...match, art: { state: 'queued', manifestUrl: null, baseUrl: null } })

    expect(koMarks().length).toBeGreaterThan(0)
    await act(async () => koMarks()[0]?.click())
    expect(seekLine()?.getAttribute('aria-valuenow')).not.toBe('0')
  })

  test('says when the numbers of a match may be off', async () => {
    await open({ ...match, isReliable: false })
    expect(container.querySelector('[role="note"]')?.textContent).toContain('Some numbers in this match may be off')
  })

  test('keeps the page when the replay fails to download', async () => {
    const report = spyOn(console, 'error').mockImplementation(() => {})

    // not a timeline, so it isn't asked for again
    await open(match, { stepMs: undefined })
    report.mockRestore()

    expect(container.querySelector('.btv canvas')).toBeNull()
    expect(container.textContent).toContain('Player A')
  })

  test('downloads a replay that failed again on try again, and plays it', async () => {
    const report = spyOn(console, 'error').mockImplementation(() => {})

    await open(match, { stepMs: undefined })
    report.mockRestore()

    expect(container.textContent).toContain("Couldn't read this replay.")
    expect(seekLine()).toBeNull()

    timelineAnswer = () => Response.json(demo.timeline)

    await act(async () => {
      container.querySelector<HTMLElement>('.btv-state-line .btv-raised')?.click()
      await Bun.sleep(20)
    })

    expect(container.querySelector('.btv canvas')).not.toBeNull()
    expect(seekLine()).not.toBeNull()
    expect(container.querySelector('.btv-state-line button')).toBeNull()
  })

  test('offers no try again for a match without a replay to download', async () => {
    await open({ ...match, timelinePath: null })

    expect(container.querySelector('.btv-state-line button')).toBeNull()
  })

  test('leaves a match without insights, as a free-for-all, on the plain page', async () => {
    await open({ ...match, insights: null })

    expect(container.querySelector('.btv')).toBeNull()
    expect(container.querySelector('h1')?.textContent).toBe(match.mapName)
  })
})

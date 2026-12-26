import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, spyOn, test } from 'bun:test'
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

const koMarks = () => [...container.querySelectorAll<HTMLButtonElement>('[role="toolbar"][aria-label="KOs"] button')]

const labelOf = (element: Element | null | undefined) => element?.getAttribute('aria-label')

const findingLines = () => [
  ...container.querySelectorAll<HTMLButtonElement>(
    'section[aria-labelledby="fix"] [aria-pressed], section[aria-labelledby="worked"] [aria-pressed]',
  ),
]

const pickedLines = () =>
  findingLines()
    .filter((line) => line.getAttribute('aria-pressed') === 'true')
    .map(labelOf)

const findingTimes = () => container.querySelector<HTMLElement>('section[aria-label][data-title^="What "]')
const timeCards = () => [...(findingTimes()?.querySelectorAll<HTMLButtonElement>('button[aria-current]') ?? [])]

const watchAll = () =>
  [...(findingTimes()?.querySelectorAll('button') ?? [])].find((button) => button.textContent?.startsWith('Watch all'))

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
    // what was pressed isn't known, only what landed
    expect(hasSection('fix') && hasSection('worked')).toBe(true)
    expect(hasSection('moves')).toBe(true)
    expect(container.textContent).not.toContain('Every follow-up')
  })

  test('shows what was pressed and what followed in a replay that recorded it', async () => {
    await open(match)

    expect(hasSection('fix') && hasSection('worked')).toBe(true)

    const allStrings = [...container.querySelectorAll('button')].find(
      (button) => button.textContent === 'Every follow-up',
    )

    const followed = () => container.querySelectorAll('button[aria-label*=" then "]').length

    expect(followed()).toBe(0)

    await act(async () => allStrings?.click())
    expect(followed()).toBeGreaterThan(0)
  })

  test('gives every finding a line, and shows every time the picked one happened', async () => {
    await open(match)

    const labels = findingLines().map(labelOf)

    expect(labels.length).toBeGreaterThan(2)

    for (const label of labels) {
      await act(async () =>
        findingLines()
          .find((line) => labelOf(line) === label)
          ?.click(),
      )

      const count = Number(label?.match(/, (\d+) times/)?.[1] ?? 1)

      expect(pickedLines()).toEqual([label])
      expect(labelOf(findingTimes())).toBe(label)
      expect(timeCards()).toHaveLength(count)
      expect(watchAll()?.textContent).toBe(count > 1 ? `Watch all ${count}` : undefined)
    }
  })

  test('starts with the costliest thing to fix, and says which list the times are from', async () => {
    await open(match)

    const worked = container.querySelector<HTMLButtonElement>('section[aria-labelledby="worked"] [aria-pressed]')

    expect(pickedLines()).toEqual([labelOf(findingLines()[0])])
    expect(findingTimes()?.dataset.title).toBe('What to fix')

    await act(async () => worked?.click())
    expect(findingTimes()?.dataset.title).toBe('What worked')
  })

  test('opens the times under their line on a narrow page', async () => {
    const wide = globalThis.matchMedia

    const narrow = spyOn(globalThis, 'matchMedia').mockImplementation((query) =>
      query === '(min-width: 64rem)' ? Object.assign(new EventTarget(), wide('(max-width: 0px)')) : wide(query),
    )

    await open(match)
    narrow.mockRestore()

    expect(findingTimes()).not.toBeNull()

    expect(container.querySelector('section[aria-labelledby="fix"] section[data-title="What to fix"]')).toBe(
      findingTimes(),
    )
  })

  test('plays a pressed time as one of its finding, and all of them from the first', async () => {
    await open(match)

    const count = timeCards().length

    expect(count).toBeGreaterThan(1)

    await act(async () => timeCards()[1]?.click())
    expect(container.textContent).toContain(`2 of ${count}Back to What to fix`)

    await act(async () => watchAll()?.click())
    expect(container.textContent).toContain(`1 of ${count}Back to What to fix`)
  })

  test('walks the times of a finding with the arrow keys', async () => {
    await open(match)

    const press = (key: string) =>
      act(async () => {
        document.activeElement?.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }))
      })

    await act(async () => timeCards()[0]?.focus())
    await press('ArrowRight')
    expect(document.activeElement).toBe(timeCards()[1] ?? null)

    await press('ArrowLeft')
    expect(document.activeElement).toBe(timeCards()[0] ?? null)
  })

  test('lists every move a player pressed with how often it landed', async () => {
    await open(match)

    const moves = [...container.querySelectorAll('section[aria-labelledby="moves"] button[aria-label*="landed"]')]

    expect(moves.length).toBeGreaterThan(0)
    expect(moves.every((move) => /landed \d+ of \d+/.test(move.getAttribute('aria-label') ?? ''))).toBe(true)
  })

  test('shows what is read from the openings while the replay loads', async () => {
    await open(match, {}, neverAnswers)

    expect(hasSection('fix') && hasSection('worked')).toBe(true)
    expect(timeCards().length).toBeGreaterThan(0)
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

    expect(container.textContent).toContain("Custom games can't be played back.")
    expect(container.textContent).toContain('Player A')
    expect(hasSection('fix') && hasSection('worked')).toBe(true)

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

    const shown = () => container.textContent
    // a move that landed more than once, so there are others to step through
    const moves = [...container.querySelectorAll<HTMLElement>('section[data-title="Moves"] button')]
    const mark = moves.find((move) => /landed ([2-9]|\d\d) of/.test(move.getAttribute('aria-label') ?? ''))

    await act(async () => mark?.click())
    expect(shown()).toMatch(/1 of \d+Back to Moves/)

    await act(async () => container.querySelector<HTMLElement>('[aria-label="Next one"]')?.click())
    expect(shown()).toMatch(/2 of \d+Back/)

    await act(async () => container.querySelector<HTMLElement>('[aria-label="Previous one"]')?.click())
    await act(async () => container.querySelector<HTMLElement>('[aria-label="Previous one"]')?.click())
    expect(shown()).toMatch(/(\d+) of \1Back/)

    await act(async () => buttonOf('Back to Moves')?.click())
    expect(shown()).not.toContain('Back to')
  })

  test('plays a KO from its mark on the timeline, which needs no way back', async () => {
    await open(match)

    expect(koMarks()).toHaveLength(4)

    await act(async () => koMarks()[0]?.click())
    expect(Number(seekLine()?.getAttribute('aria-valuenow'))).toBeGreaterThan(0)
    expect(container.textContent).not.toContain('Back to')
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

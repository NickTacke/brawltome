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
  path = '/',
): Promise<void> {
  const router = createRouter({ routeTree, history: createMemoryHistory({ initialEntries: [path] }) })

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

describe('the match page', () => {
  test('plays the replay with the damage and KOs as its only seek line', async () => {
    await open(match)

    expect(container.querySelector('.btv canvas')).not.toBeNull()
    expect(container.querySelectorAll('[role="slider"]')).toHaveLength(1)
    expect(seekLine()).not.toBeNull()
  })

  test('lists every opening beside it, and only the KOs when asked', async () => {
    await open(match)

    const rows = () => container.querySelectorAll('[data-moment]')
    const kosOnly = [...container.querySelectorAll('button')].find((button) => button.textContent === 'KOs')

    expect(rows()).toHaveLength(48)

    await act(async () => kosOnly?.click())
    expect(rows()).toHaveLength(4)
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

  const timesOf = (id: string) => [
    ...container.querySelectorAll<HTMLElement>(`section[aria-labelledby="${id}"] [role="toolbar"]`),
  ]

  test('lays every finding open with all its times, and one press to watch them all', async () => {
    await open(match)

    const fixes = timesOf('fix')

    expect(fixes.length).toBeGreaterThan(1)
    expect(container.querySelector('section[aria-labelledby="fix"] [aria-pressed]')).toBeNull()

    for (const fix of fixes) {
      const marks = [...fix.querySelectorAll('button')]
      const all = marks.find((mark) => mark.textContent?.startsWith('Watch all'))
      const times = marks.filter((mark) => mark !== all)

      expect(times.length).toBeGreaterThan(0)
      expect(all?.textContent ?? `Watch all ${times.length}`).toBe(`Watch all ${times.length}`)
      expect(times.length === 1 || all !== undefined).toBe(true)
    }
  })

  test('shows the times of one finding at a time in its second version, fixes and what worked in one list', async () => {
    await open(match, {}, undefined, '/?player=b')

    const lines = () => [
      ...container.querySelectorAll<HTMLButtonElement>(
        'section[aria-labelledby="fix"] button[aria-pressed], section[aria-labelledby="worked"] button[aria-pressed]',
      ),
    ]

    const picked = () =>
      lines()
        .filter((line) => line.getAttribute('aria-pressed') === 'true')
        .map((line) => line.getAttribute('aria-label'))

    const times = () => container.querySelector('section[aria-label][data-title^="What "]')
    const first = lines()[0]?.getAttribute('aria-label') ?? 'none'
    const worked = container.querySelector<HTMLButtonElement>('section[aria-labelledby="worked"] button[aria-pressed]')
    const workedLabel = worked?.getAttribute('aria-label') ?? 'none'

    expect(hasSection('fix') && hasSection('worked')).toBe(true)
    expect(picked()).toEqual([first])
    expect(times()?.getAttribute('aria-label')).toBe(first)
    expect(times()?.getAttribute('data-title')).toBe('What to fix')

    await act(async () => worked?.click())

    expect(picked()).toEqual([workedLabel])
    expect(times()?.getAttribute('aria-label')).toBe(workedLabel)
    expect(times()?.getAttribute('data-title')).toBe('What worked')
    expect(times()?.querySelectorAll('[role="toolbar"] button').length).toBeGreaterThan(0)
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

    expect(
      container.querySelectorAll('section[aria-labelledby="worked"] [role="toolbar"] button').length,
    ).toBeGreaterThan(0)
  })

  test('has a picture of every KO in the list', async () => {
    await open(match)

    const kos = match.insights?.insights.knockouts ?? []

    expect(kos.length).toBeGreaterThan(0)
    expect(container.querySelectorAll('aside canvas[aria-label^="KO at"]')).toHaveLength(kos.length)
  })

  test('keeps the page round a replay that cannot be played', async () => {
    await open({ ...match, timelinePath: null })

    expect(container.textContent).toContain("Custom games can't be played back.")
    expect(container.textContent).toContain('Player A')
    expect(seekLine()).not.toBeNull()

    await act(async () => {
      seekLine()?.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, clientX: 0 }))
    })

    // only the time: no picture that never comes, and no damage read from nowhere
    expect(seekLine()?.textContent).toContain('0:00')
    expect(container.querySelector('canvas')).toBeNull()
    expect(hasSection('fix') && hasSection('worked')).toBe(true)
  })

  test('leaves no room for pictures while the art fails to load', async () => {
    const report = spyOn(globalThis, 'reportError').mockImplementation(() => {})

    const hover = () =>
      act(async () => {
        seekLine()?.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, clientX: 0 }))
      })

    artAnswer = async () => new Response('', { status: 404 })
    await open(match)
    await hover()
    report.mockRestore()

    expect(container.textContent).toContain("Couldn't draw this match.")
    expect(seekLine()?.querySelector('canvas')).toBeNull()

    artAnswer = neverAnswers
    await act(async () => container.querySelector<HTMLElement>('.btv-retry')?.click())
    await hover()

    expect(seekLine()?.querySelector('canvas')).not.toBeNull()
  })

  test('says so while the match is drawn, and when that failed', async () => {
    await open({ ...match, art: { state: 'queued', manifestUrl: null, baseUrl: null } })
    expect(container.textContent).toContain('Drawing the match.')

    await act(async () => root.unmount())
    container.remove()

    await open({ ...match, art: { state: 'failed', manifestUrl: null, baseUrl: null } })
    expect(container.textContent).toContain("Couldn't draw this match.")
  })

  test('plays the clip of a pressed mark, steps through its others and leads back', async () => {
    await open(match)

    const shown = () => container.textContent
    const mark = container.querySelector<HTMLElement>('button[aria-label^="Openings:"]')

    await act(async () => mark?.click())
    expect(shown()).toMatch(/1 of \d+Back to Damage dealt/)

    await act(async () => container.querySelector<HTMLElement>('[aria-label="Next one"]')?.click())
    expect(shown()).toMatch(/2 of \d+Back/)

    await act(async () => container.querySelector<HTMLElement>('[aria-label="Previous one"]')?.click())
    await act(async () => container.querySelector<HTMLElement>('[aria-label="Previous one"]')?.click())
    expect(shown()).toMatch(/(\d+) of \1Back/)

    await act(async () => buttonOf('Back to Damage dealt')?.click())
    expect(shown()).not.toContain('Back to')
  })

  test('plays a KO from its mark on the timeline, which needs no way back', async () => {
    await open(match)

    expect(koMarks()).toHaveLength(4)

    await act(async () => koMarks()[0]?.click())
    expect(Number(seekLine()?.getAttribute('aria-valuenow'))).toBeGreaterThan(0)
    expect(container.textContent).not.toContain('Back to')
  })

  test('offers no clip while the match is still being drawn', async () => {
    await open({ ...match, art: { state: 'queued', manifestUrl: null, baseUrl: null } })

    expect(koMarks().length).toBeGreaterThan(0)
    await act(async () => koMarks()[0]?.click())
    expect(seekLine()?.getAttribute('aria-valuenow')).toBe('0')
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

  test('leaves a match without insights, as a free-for-all, on the plain page', async () => {
    await open({ ...match, insights: null })

    expect(container.querySelector('.btv')).toBeNull()
    expect(container.querySelector('h1')?.textContent).toBe(match.mapName)
  })
})

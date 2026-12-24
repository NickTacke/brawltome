import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from 'bun:test'
import { GlobalRegistrator } from '@happy-dom/global-registrator'
import { createMemoryHistory, createRouter, RouterContextProvider } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import { act } from 'react'
import type { Root } from 'react-dom/client'
import { createRoot } from 'react-dom/client'
import { SittingList } from '../src/components/matches/list/SittingList'
import type { ListMatch } from '../src/components/matches/matches-model'
import { routeTree } from '../src/routeTree.gen'

const now = new Date('2026-12-22T12:00:00.000Z')

let root: Root
let container: HTMLElement

beforeAll(() => {
  GlobalRegistrator.register()
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
})

afterAll(async () => {
  await GlobalRegistrator.unregister()
})

beforeEach(() => {
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})

afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
})

// one player's matches, a minute apart: m1 is the newest
function matchOf(place: number, brawlhallaId = 10): ListMatch {
  const player = (slot: number, id: number, isWinner: boolean) => ({
    slot,
    brawlhallaId: id,
    name: `player ${id}`,
    team: slot,
    legendId: 1,
    legendName: 'Kor',
    legendKey: 'kor',
    kos: 0,
    deaths: isWinner ? 1 : 3,
    damageDealt: 100,
    score: null,
    isWinner,
  })

  return {
    id: `m${place}`,
    patch: '11.02',
    mapName: 'Mishima Dojo',
    modeName: 'Stock',
    isRanked: true,
    isCustom: false,
    queue: 'ranked',
    hasTeams: false,
    stocks: 3,
    durationMs: 180_000,
    parsedAt: new Date(now.getTime() - place * 60_000).toISOString(),
    mapPictureUrl: null,
    players: [player(1, brawlhallaId, true), player(2, 1000 + place, false)],
  }
}

function matchesOf(from: number, to: number): ListMatch[] {
  return Array.from({ length: to - from + 1 }, (_, index) => matchOf(from + index))
}

async function show(element: ReactNode): Promise<void> {
  const router = createRouter({ routeTree, history: createMemoryHistory() })

  await act(async () => root.render(<RouterContextProvider router={router}>{element}</RouterContextProvider>))
}

const lines = () => container.querySelectorAll('li[data-match]').length
const noteText = () => container.querySelector('h2 > span > span:last-child > span:last-child')?.textContent
const foldButton = () => container.querySelector<HTMLButtonElement>('button[aria-expanded]')

const lineHeightPx = 64

// a sitting of twenty whose last line stands at a height in the window once it is open
async function showLongFold(openTop: number) {
  const scrolled: ScrollToOptions[] = []

  window.scrollBy = ((options: ScrollToOptions) => scrolled.push(options)) as typeof window.scrollBy

  await show(<SittingList matches={matchesOf(1, 20)} now={now} isCut={false} showMoreCount={0} />)

  const button = foldButton()

  if (!button) {
    throw new Error('a long sitting has a line that opens it')
  }

  button.getBoundingClientRect = () => ({ top: openTop + (lines() - 20) * lineHeightPx }) as DOMRect

  return { button, scrolled }
}

describe('a sitting in everyone’s matches', () => {
  test('a sitting’s name leads to the player’s page', async () => {
    await show(<SittingList matches={matchesOf(1, 3)} now={now} isCut={false} showMoreCount={0} />)

    expect(container.querySelector('h2 a')?.getAttribute('href')).toBe('/player/10')
    expect(container.querySelector('h2 a')?.textContent).toBe('player 10')
  })

  test('its head says how long ago the newest match somebody knows the time of was, folded or not', async () => {
    const unknown = { ...matchOf(1), playedAt: null, arrivedAt: null }

    await show(<SittingList matches={[unknown, ...matchesOf(7, 14)]} now={now} isCut showMoreCount={0} />)
    expect(noteText()).toBe('7m ago')

    await act(async () => foldButton()?.click())
    expect(noteText()).toBe('7m ago')
  })

  test('its head goes by the newest played, also when an older one was read later', async () => {
    const [newest, older] = matchesOf(2, 3)

    if (!newest || !older) {
      throw new Error('there are two matches')
    }

    await show(<SittingList matches={[older, newest]} now={now} isCut={false} showMoreCount={0} />)
    expect(noteText()).toBe('2m ago')
  })

  test('its head says now for one just played, and the patch when nobody knows', async () => {
    const noteOf = async (match: ListMatch) => {
      await show(<SittingList matches={[match]} now={now} isCut={false} showMoreCount={0} />)

      return noteText()
    }

    expect(await noteOf(matchOf(0))).toBe('now')
    expect(await noteOf({ ...matchOf(0), playedAt: null, arrivedAt: null })).toBe('Patch 11.02')
  })

  test('of eight shows the newest five and how many there are, of seven all of them', async () => {
    await show(<SittingList matches={matchesOf(1, 8)} now={now} isCut={false} showMoreCount={0} />)
    expect(lines()).toBe(5)
    expect(foldButton()?.textContent).toBe('All 8matches')
    expect(foldButton()?.getAttribute('aria-expanded')).toBe('false')

    await show(<SittingList matches={matchesOf(1, 7)} now={now} isCut={false} showMoreCount={0} />)
    expect(lines()).toBe(7)
    expect(foldButton()).toBeNull()
  })

  test('that may go on behind Show more doesn’t say it is all of them', async () => {
    await show(<SittingList matches={matchesOf(1, 8)} now={now} isCut showMoreCount={0} />)

    expect(foldButton()?.textContent).toBe('8+matches')
    expect(foldButton()?.getAttribute('aria-label')).toBe('8 or more matches')
  })

  test('its last line opens it and folds it again, and stays where it is in the window while it folds', async () => {
    const { button, scrolled } = await showLongFold(100)

    await act(async () => button.click())
    expect(lines()).toBe(20)
    expect(button.textContent).toBe('Less')
    expect(button.getAttribute('aria-expanded')).toBe('true')
    expect(scrolled).toEqual([])

    await act(async () => button.click())
    expect(lines()).toBe(5)
    expect(scrolled).toEqual([{ top: -15 * lineHeightPx, behavior: 'instant' }])
  })

  test('folds without moving the page when its last line is below the window', async () => {
    const { button, scrolled } = await showLongFold(window.innerHeight)

    await act(async () => button.click())
    await act(async () => button.click())
    expect(lines()).toBe(5)
    expect(scrolled).toEqual([])
  })

  test('shown whole, it stays so when a newer match makes it long enough to fold', async () => {
    await show(<SittingList matches={matchesOf(2, 8)} now={now} isCut={false} showMoreCount={0} />)
    expect(lines()).toBe(7)

    await show(<SittingList matches={matchesOf(1, 8)} now={now} isCut={false} showMoreCount={0} />)
    expect(lines()).toBe(8)
    expect(foldButton()?.textContent).toBe('Less')
  })

  test('stays open, and the same element, when newer matches come in and older ones are loaded', async () => {
    await show(<SittingList matches={matchesOf(5, 14)} now={now} isCut showMoreCount={0} />)
    await act(async () => foldButton()?.click())

    const section = container.querySelector('section')

    expect(lines()).toBe(10)

    await show(<SittingList matches={matchesOf(3, 14)} now={now} isCut showMoreCount={0} />)
    expect(lines()).toBe(12)

    await show(<SittingList matches={matchesOf(3, 20)} now={now} isCut showMoreCount={1} />)
    expect(lines()).toBe(18)
    expect(container.querySelector('section')).toBe(section)
  })

  test('folded, it opens once Show more brings older matches of it', async () => {
    await show(<SittingList matches={matchesOf(1, 10)} now={now} isCut showMoreCount={0} />)
    expect(lines()).toBe(5)

    await show(<SittingList matches={matchesOf(1, 20)} now={now} isCut showMoreCount={1} />)
    expect(lines()).toBe(20)
  })

  test('folded, it stays so when the list reads on by itself', async () => {
    await show(<SittingList matches={matchesOf(5, 14)} now={now} isCut showMoreCount={1} />)
    await show(<SittingList matches={matchesOf(4, 24)} now={now} isCut showMoreCount={1} />)

    expect(lines()).toBe(5)
  })

  test('folded, it stays so while newer matches push its oldest off the page', async () => {
    await show(<SittingList matches={matchesOf(5, 14)} now={now} isCut showMoreCount={0} />)
    await show(<SittingList matches={matchesOf(1, 10)} now={now} isCut showMoreCount={0} />)

    expect(lines()).toBe(5)
  })
})

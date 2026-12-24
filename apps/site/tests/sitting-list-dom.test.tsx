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

const lines = () => container.querySelectorAll('li').length
const noteText = () => container.querySelector('h2 > span > span:last-child > span:last-child')?.textContent
const foldButton = () => container.querySelector<HTMLButtonElement>('button[aria-expanded]')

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

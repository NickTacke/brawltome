import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from 'bun:test'
import { legendWeapons } from '@brawltome/contracts/legend-weapons'
import { GlobalRegistrator } from '@happy-dom/global-registrator'
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router'
import { act } from 'react'
import type { Root } from 'react-dom/client'
import { createRoot } from 'react-dom/client'
import type { LegendPlace } from '../src/components/player/LegendPlace'
import { LegendRoster } from '../src/components/player/LegendRoster'
import type { CareerLegend, RankedLegend } from '../src/components/player/weapon-stats'

const [legendId] = [...legendWeapons.keys()] as [number]
const playerId = 7

const legend = {
  legendId,
  legendNameKey: 'wu shang',
  level: 20,
  xp: 1000,
  games: 10,
  wins: 6,
  matchTime: 1000,
  kos: 5,
  falls: 2,
  suicides: 0,
  teamKos: 0,
  damageDealt: '160',
  damageTaken: '90',
  weaponOne: { heldTime: 300, damage: '100', kos: 3 },
  weaponTwo: { heldTime: 200, damage: '50', kos: 1 },
  unarmed: { damage: '10', kos: 1 },
} as unknown as CareerLegend

const ranked = { legendId, tier: 'Platinum 5', rating: 1955, peakRating: 1999, wins: 6, games: 10 } as RankedLegend

function placeAt(region: number, global: number): LegendPlace {
  return {
    legend: { id: legendId, name: 'Wu Shang' },
    rank: { region, global },
    region: 'EU',
    rating: 1955,
    peakRating: 1999,
    tier: 'Platinum 5',
    wins: 6,
    games: 10,
    seenAt: '2026-12-24T12:00:00.000Z',
  }
}

describe("a player's places on their legends", () => {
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

  // the open details link to the leaderboard, so they need a router
  async function mount(places: LegendPlace[]) {
    const element = <LegendRoster playerId={playerId} legends={[legend]} rankedLegends={[ranked]} places={places} />
    const routeTree = createRootRoute({ component: () => element })
    const router = createRouter({ routeTree, history: createMemoryHistory({ initialEntries: ['/'] }) })

    await act(async () => {
      await router.load()
      root.render(<RouterProvider router={router as never} />)
    })
  }

  const tile = () => container.querySelector<HTMLElement>('[data-tile]')

  async function openedLinks(): Promise<Array<[string | null, string | null]>> {
    await act(async () => tile()?.click())

    return [...container.querySelectorAll('[data-tile-detail] a')].map((link) => [
      link.textContent,
      link.getAttribute('href'),
    ])
  }

  test('show the global one on the portrait', async () => {
    await mount([placeAt(3, 7)])

    expect(tile()?.textContent).toBe('#71,955')
    expect(tile()?.getAttribute('aria-label')).toBe('wu shang, #7 Global')
  })

  test('stay off the portrait past the top 100', async () => {
    await mount([placeAt(40, 101)])

    expect(tile()?.textContent).toBe('1,955')
    expect(tile()?.getAttribute('aria-label')).toBe('wu shang')
  })

  test('link to the page of the board they are on', async () => {
    await mount([placeAt(50, 101)])

    expect(await openedLinks()).toEqual([
      ['#50 EU', '/leaderboard?legend=wu+shang&region=EU&found=7#row-7'],
      ['#101 Global', '/leaderboard?legend=wu+shang&region=all&page=3&found=7#row-7'],
    ])
  })

  test('are left out for a legend without one', async () => {
    await mount([])

    expect(tile()?.textContent).toBe('1,955')
    expect(await openedLinks()).toEqual([])
  })
})

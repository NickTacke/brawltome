import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  mock,
  setSystemTime,
  spyOn,
  test,
} from 'bun:test'
import { GlobalRegistrator } from '@happy-dom/global-registrator'
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import { act } from 'react'
import type { Root } from 'react-dom/client'
import { createRoot } from 'react-dom/client'
import type { StatsPageData } from '../src/server/load-stats'
import { climberOf, climbersIn, hoursOf, laddersOf, legendOf, regionLadder, seasonOf } from './stats-fixtures'

const ladders = laddersOf([
  regionLadder('1v1', 'EU', { 1500: 300, 1700: 100 }),
  regionLadder('1v1', 'BRZ', { 1500: 200 }),
  regionLadder('2v2', 'EU', { 1500: 150, 1700: 50 }),
])

const moves = (share: number, from: number, to: number) => ({
  picks: [
    { scope: 'all' as const, share },
    { scope: 'EU' as const, share },
  ],
  changes: [{ scope: 'all' as const, from, to, margin: 0.001 }],
})

const legends = seasonOf(
  [
    legendOf('teros', { ...moves(0.06, 0.02, 0.05), weapons: ['Axe', 'Hammer'] }),
    legendOf('diana', { ...moves(0.03, 0.04, 0.03), weapons: ['Bow', 'Blasters'] }),
  ],
  {
    scopes: [
      { scope: 'all', players: 1304, ladderPlayers: 2426 },
      { scope: 'EU', players: 500, ladderPlayers: 710 },
    ],
  },
)

const data: StatsPageData = {
  ladders,
  legends,
  hours: hoursOf(['EU', 'BRZ']),
  climbers: [climbersIn('EU', [climberOf(1, 100)]), climbersIn('BRZ', [climberOf(2, 120)])],
}

let root: Root
let container: HTMLElement

async function mount(element: ReactNode) {
  const rootRoute = createRootRoute({ component: () => element })
  const router = createRouter({ routeTree: rootRoute, history: createMemoryHistory({ initialEntries: ['/stats'] }) })

  await router.load()

  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
  await act(async () => root.render(<RouterProvider router={router} />))
}

async function mountPage(changes: Partial<StatsPageData> = {}) {
  const { StatsPage } = await import('../src/components/stats/StatsPage')

  await mount(<StatsPage {...data} {...changes} />)
}

function section(id: string): HTMLElement {
  const found = container.querySelector<HTMLElement>(`section[aria-labelledby="${id}"]`)

  if (!found) {
    throw new Error(`no section ${id}`)
  }

  return found
}

function textOf(id: string): string {
  return section(id).textContent ?? ''
}

function buttonNamed(within: HTMLElement, name: string): HTMLButtonElement {
  const found = [...within.querySelectorAll('button')].find(
    (button) => (button.getAttribute('aria-label') ?? button.textContent ?? '').trim() === name,
  )

  if (!found) {
    throw new Error(`no button ${name}`)
  }

  return found
}

function click(within: HTMLElement, name: string) {
  act(() => buttonNamed(within, name).click())
}

function pickRegion(name: string, current = 'Global') {
  const trigger = [...container.querySelectorAll('button')].find((button) => button.textContent?.includes(current))

  act(() => trigger?.click())

  const option = [...document.querySelectorAll('button')].find(
    (button) => button !== trigger && button.textContent?.startsWith(name),
  )

  if (!option) {
    throw new Error(`no region ${name}`)
  }

  act(() => option.click())
}

function tileNames(within: Element | null | undefined): string[] {
  return [...(within?.querySelectorAll('[data-tile]') ?? [])].map((tile) => tile.getAttribute('aria-label') ?? '')
}

beforeAll(() => {
  GlobalRegistrator.register({ url: 'http://localhost/stats' })
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
})

beforeEach(() => {
  // ten past six in the evening in utc, an hour later for this visitor
  setSystemTime(new Date('2026-12-21T18:10:00.000Z'))
  spyOn(Date.prototype, 'getTimezoneOffset').mockReturnValue(-60)
})

afterEach(() => {
  act(() => root.unmount())
  container.remove()
  mock.restore()
  setSystemTime()
})

afterAll(async () => {
  await GlobalRegistrator.unregister()
})

describe('the stats page', () => {
  test('names the season, its first day and that it is unfinished', async () => {
    await mountPage({ ladders: { ...ladders, startsAt: '2026-12-16T23:30:00.000Z' } })

    expect(container.querySelector('h1')?.textContent).toBe('Season 43')
    expect(container.textContent).toContain('WIP')
    expect(container.textContent).toContain('Ranked since December 16')
  })

  test.each([null, hoursOf([])])('leaves out the sections that have nothing', async (hours) => {
    await mountPage({ legends: null, hours, climbers: [climbersIn('EU', [])] })

    expect([...container.querySelectorAll('h2')].map(({ textContent }) => textContent)).toEqual(['Ranks'])
  })
})

describe('ranks', () => {
  test('says where a rating stands, and counts teams in 2v2', async () => {
    await mountPage()

    expect(textOf('ranks')).toContain('600 players with 10+ games')
    expect(section('ranks').querySelector('output')?.textContent).toBe('Top 17% at 1600 Elo, Gold')

    click(section('ranks'), '2v2')

    expect(textOf('ranks')).toContain('200 teams with 10+ games')
    expect(section('ranks').querySelector('output')?.textContent).toBe('Top 25% at 1600 Elo, Gold')
  })

  test('keeps the players the headline counts bright', async () => {
    await mountPage()

    const isDim = (rating: number) =>
      section('ranks').querySelector(`[data-rating="${rating}"] > span`)?.className.includes('opacity-45')

    expect(isDim(1500)).toBe(true)
    expect(isDim(1700)).toBe(false)

    // the lower half is told who is behind them instead
    act(() => section('ranks').querySelector<HTMLButtonElement>('[data-rating="1400"]')?.click())

    expect(isDim(1500)).toBe(true)
    expect(isDim(1300)).toBe(false)
  })

  test('keeps the headline beside a high rating inside the chart', async () => {
    await mountPage()

    const headline = () =>
      [...section('ranks').querySelectorAll('[aria-hidden="true"] > .numeric')].find(({ textContent }) =>
        textContent?.includes('Elo,'),
      )

    expect(headline()?.className).toContain('left-3')

    act(() => section('ranks').querySelector<HTMLButtonElement>('[data-rating="2200"]')?.click())

    expect(headline()?.className).toContain('right-3')
  })

  test('says there are too few players instead of drawing an empty chart', async () => {
    await mountPage({ ladders: laddersOf([]) })

    expect(textOf('ranks')).toContain('Too few players this season yet for a chart.')
  })

  test('names the region that has too few', async () => {
    await mountPage()
    pickRegion('Japan')

    expect(textOf('ranks')).toContain('Too few players from Japan this season yet for a chart.')
  })
})

describe('legends', () => {
  test('opens on the pick rates, and says how many of the players they are from', async () => {
    await mountPage()

    expect(tileNames(section('legends'))).toEqual(['Teros, 6.0%', 'Diana, 3.0%'])
    expect(textOf('legends')).toContain('1v1 · 1,304 of 2,426 Diamond players')

    pickRegion('Europe')

    expect(textOf('legends')).toContain('1v1 · 500 of 710 Diamond players')
  })

  test('puts the rises and the drops each on their own side', async () => {
    await mountPage()
    click(section('legends'), 'Changes')

    const [more, less] = [...section('legends').querySelectorAll('h3')].map(
      (title) => title.parentElement?.parentElement,
    )

    expect(textOf('legends')).toContain('1v1 pick rate vs last season · the same 814 Diamond players')
    expect(more?.textContent).toContain('Played more')
    expect(tileNames(more)).toEqual(['Teros, 2.0 → 5.0%'])
    expect(less?.textContent).toContain('Played less')
    expect(tileNames(less)).toEqual(['Diana, 4.0 → 3.0%'])
  })

  test('says when a region shows the global picks', async () => {
    await mountPage()
    pickRegion('Brazil')

    expect(textOf('legends')).toContain('1v1 · Global, too few players from Brazil yet')

    // europe has pick rates of its own, but too few players from both seasons
    pickRegion('Europe', 'Brazil')
    click(section('legends'), 'Changes')

    expect(textOf('legends')).toContain(
      '1v1 pick rate vs last season · Global, too few players from Europe seen in both',
    )

    expect(tileNames(section('legends'))).toEqual(['Teros, 2.0 → 5.0%', 'Diana, 4.0 → 3.0%'])
  })

  test('filters by weapon, also after another region, until it is cleared', async () => {
    await mountPage()

    expect(tileNames(section('legends'))).toEqual(['Teros, 6.0%', 'Diana, 3.0%'])

    click(section('legends'), 'Bow')

    expect(tileNames(section('legends'))).toEqual(['Diana, 3.0%'])

    pickRegion('Europe')

    expect(tileNames(section('legends'))).toEqual(['Diana, 3.0%'])

    click(section('legends'), 'All weapons')

    expect(tileNames(section('legends'))).toHaveLength(2)
  })

  test('lets go of a weapon that is clicked again', async () => {
    await mountPage()
    click(section('legends'), 'Bow')
    click(section('legends'), 'Bow')

    expect(tileNames(section('legends'))).toHaveLength(2)
  })

  test('calls the numbers of an open legend global when they are not from the chosen region', async () => {
    await mountPage()
    pickRegion('Europe')
    click(section('legends'), 'Teros, 6.0%')

    // europe has its own pick rates only
    expect(textOf('legends')).toContain('Pick rate6.0%')
    expect(textOf('legends')).not.toContain('Global pick rate')
    expect(textOf('legends')).toContain('Global since last season2.0 → 5.0%')
    expect(textOf('legends')).toContain('Global win rate')

    pickRegion('Brazil', 'Europe')
    click(section('legends'), 'Teros, 6.0%')

    expect(textOf('legends')).toContain('Global pick rate6.0%')
  })

  test('keeps a legend open while the numbers stay the same ones', async () => {
    await mountPage()
    click(section('legends'), 'Changes')
    click(section('legends'), 'Teros, 2.0 → 5.0%')
    pickRegion('Europe')

    expect(section('legends').querySelector('[aria-label="Close details"]')).not.toBeNull()
  })
})

describe('busiest hours', () => {
  function cellsOf(row: Element | undefined): Element[] {
    return [...(row?.querySelector('[aria-hidden="true"]')?.children ?? [])]
  }

  test('starts with the region near the visitor, in their own time', async () => {
    spyOn(Intl.DateTimeFormat.prototype, 'resolvedOptions').mockReturnValue({
      ...new Intl.DateTimeFormat('en-GB').resolvedOptions(),
      timeZone: 'Europe/Amsterdam',
      hour12: false,
    })

    await mountPage()

    const [first, second] = section('hours').querySelectorAll('li')

    expect(first?.textContent).toContain('Europenear you')
    expect(second?.textContent).toBe('Brazil22:00–01:00')

    const cells = cellsOf(first)

    expect(cells).toHaveLength(24)
    expect(cells.findIndex(({ className }) => className.includes('ring-1'))).toBe(19)

    const axis = [...(section('hours').querySelector(String.raw`.mb-1\.5 > div`)?.children ?? [])]

    const labelsWithout = (...hiding: string[]) =>
      axis
        .filter((label) => !hiding.includes(label.firstElementChild?.className ?? ''))
        .map(({ textContent }) => textContent)

    // it is 19:00 for the visitor
    expect(labelsWithout('hidden')).toEqual(['00:00', '03:00', '06:00', '09:00', '12:00', '15:00', 'Now', '21:00'])
    expect(labelsWithout('hidden', 'max-md:hidden', 'max-sm:hidden')).toEqual(['00:00', '06:00', '12:00', 'Now'])
  })

  test('tells the games of an hour, and that an hour was not measured', async () => {
    const [europe] = hoursOf(['EU']).regions
    const games = (europe?.games ?? []).map((played, hour) => (hour === 0 ? null : played))

    await mountPage({ hours: { days: 7, regions: [{ region: 'EU', games }] } })

    const cells = cellsOf(section('hours').querySelector('li') ?? undefined)

    const tooltips = cells.map((cell) => {
      act(() => void cell.dispatchEvent(new MouseEvent('mouseover', { bubbles: true })))

      const text = cell.textContent

      act(() => void cell.dispatchEvent(new MouseEvent('mouseout', { bubbles: true })))

      return text
    })

    expect(tooltips.filter((text) => text?.endsWith(' 230 games an hour by the top 1,000'))).toHaveLength(1)
    expect(tooltips.filter((text) => text?.endsWith(' not measured'))).toHaveLength(1)
    expect(cells.filter(({ className }) => className.includes('border-dashed'))).toHaveLength(1)
  })

  test('says how many days the numbers cover', async () => {
    await mountPage()

    expect(textOf('hours')).toContain('last 7 days')
  })

  test('calls the first day the last 24 hours', async () => {
    await mountPage({ hours: hoursOf(['EU'], 1) })

    expect(textOf('hours')).toContain('last 24 hours')
  })

  test('puts a chosen region first, without calling it near', async () => {
    await mountPage()
    pickRegion('Brazil')

    expect(section('hours').querySelector('li')?.textContent).toStartWith('Brazil')
    expect(textOf('hours')).not.toContain('near you')
  })

  test('says so when a chosen region has no scans', async () => {
    await mountPage()
    pickRegion('Japan')

    expect(textOf('hours')).toContain('No numbers from Japan yet.')
    expect(textOf('climbers')).toContain('No one from Japan yet.')
  })
})

describe('biggest climbers', () => {
  test('shows the elo gained and both places', async () => {
    await mountPage()

    const [first] = section('climbers').querySelectorAll('li')

    expect(first?.textContent).toBe('Player 2#400 → #20 in Brazil+1202020 Elo')
  })
})

describe('the rail', () => {
  test('shows the stage as a badge in the tooltip', async () => {
    const { RailLink, railItems } = await import('../src/components/AppRail')

    await mount(
      <>
        {railItems.map((item) => (
          <RailLink key={item.to} {...item} />
        ))}
      </>,
    )

    const tooltips = [...container.querySelectorAll('a > span')].map((tooltip) =>
      [...tooltip.children].map((part) => part.textContent),
    )

    expect(tooltips).toContainEqual(['Home'])
    expect(tooltips).toContainEqual(['Statistics', 'WIP'])
    expect(tooltips).toContainEqual(['Learn', 'WIP'])
    expect(tooltips).toContainEqual(['Tournaments', 'Soon'])
  })

  test('dims only the pages that are not there yet', async () => {
    const { RailLink, railItems } = await import('../src/components/AppRail')

    await mount(
      <>
        {railItems.map((item) => (
          <RailLink key={item.to} {...item} />
        ))}
      </>,
    )

    const iconOf = (name: string) => container.querySelector(`a[aria-label="${name}"] > svg`)

    expect(iconOf('Statistics (WIP)')?.getAttribute('class')).not.toContain('opacity-60')
    expect(iconOf('Matches (WIP)')?.getAttribute('class')).not.toContain('opacity-60')
    expect(iconOf('Learn (WIP)')?.getAttribute('class')).not.toContain('opacity-60')
    expect(iconOf('Tournaments (Soon)')?.getAttribute('class')).toContain('opacity-60')
  })
})

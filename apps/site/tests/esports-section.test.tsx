import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, spyOn, test } from 'bun:test'
import { GlobalRegistrator } from '@happy-dom/global-registrator'
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router'
import { act } from 'react'
import type { Root } from 'react-dom/client'
import { createRoot } from 'react-dom/client'
import { renderToStaticMarkup } from 'react-dom/server'
import { EsportsSection } from '../src/components/player/esports/EsportsSection'
import type { EsportsResult, EsportsSet } from '../src/components/player/esports/esports-format'
import { bestFirst, finishParts } from '../src/components/player/esports/finish-parts'
import { PlayerPage } from '../src/components/player/PlayerPage'
import type { EsportsProfile, PlayerPage as PlayerPageData } from '../src/server/load-player'

const playedSet: EsportsSet = {
  id: 'set-1',
  isWin: true,
  isForfeit: false,
  score: '3-1',
  opponents: [{ brawlhallaId: 42, name: 'Rival' }],
  legendKey: null,
  opponentLegendKey: null,
}

function result(overrides: Partial<EsportsResult> = {}): EsportsResult {
  return {
    id: '1v1-100',
    tournamentId: '100',
    mode: '1v1',
    placement: 1,
    fullName: 'Brawlhalla Championship Expo 2026',
    heading: 'BCX 2026',
    title: 'BCX',
    meta: '2026',
    startTime: 1_794_700_800,
    isOfficial: true,
    isOnline: false,
    legendKey: null,
    sets: [playedSet],
    setRecord: { wins: 1, losses: 0 },
    ...overrides,
  }
}

const unplayed = result({ id: '1v1-200', tournamentId: '200', title: 'Dark Harvest', sets: [], setRecord: null })

function profile(overrides: Partial<EsportsProfile> = {}): EsportsProfile {
  return {
    earnings: 90_900,
    rankings: [
      { mode: '1v1', rank: 1, region: 'NA', gold: 3, silver: 1, bronze: 0, top8: 9 },
      { mode: '2v2', rank: 2, region: 'NA', gold: 1, silver: 0, bronze: 1, top8: 5 },
    ],
    results: [result(), result({ id: '2v2-300', tournamentId: '300', mode: '2v2', title: 'Summer Champs' })],
    ...overrides,
  }
}

const render = (esports: EsportsProfile) => renderToStaticMarkup(<EsportsSection esports={esports} />)

function finish(title: string, placement: number, overrides: Partial<EsportsResult> = {}): EsportsResult {
  const mode = overrides.mode ?? '1v1'

  return result({ id: `${mode}-${title}`, tournamentId: title, title, placement, ...overrides })
}

// enough events for the bar
function manyFinishes(mode: EsportsResult['mode'] = '1v1'): EsportsResult[] {
  const places = [1, 1, 1, 2, 3, 4, 8, 9, 32, 33, 100, 513]

  return places.map((placement, index) => finish(`event-${index}`, placement, { mode }))
}

const page: PlayerPageData = {
  player: {
    brawlhallaId: 7,
    name: 'Seven',
    aliases: [],
    clan: null,
    bestLegendNameKey: null,
    lastSkinId: null,
    currentSeason: null,
    career: null,
    esports: null,
  },
  seasonStarts: [],
  homeLadders: { '1v1': null, '2v2': null, solo2v2: null },
  ladderSeasons: [],
  legendPlaces: [],
  rankedLegends: [],
  matches: { matches: [], nextCursor: null },
  loadedAt: '2026-11-09T12:00:00.000Z',
}

// the pin button under the name is a link for a signed out visitor, so the page renders inside a small router
async function renderPlayerPage(esports: EsportsProfile | null): Promise<string> {
  const player = { ...page.player, esports }
  const refresh = { status: 'idle' as const, onRetry: () => {} }
  const element = <PlayerPage {...page} player={player} isUnarmedExcluded={false} refresh={refresh} />
  const rootRoute = createRootRoute({ component: () => element })
  const router = createRouter({ routeTree: rootRoute, history: createMemoryHistory({ initialEntries: ['/player/7'] }) })

  await router.load()

  return renderToStaticMarkup(<RouterProvider router={router} />)
}

describe('esports section', () => {
  test('renders nothing when esports is null', async () => {
    const without = await renderPlayerPage(null)
    const withResults = await renderPlayerPage(profile())

    expect(without).not.toContain('aria-labelledby="esports"')
    expect(withResults).toContain('aria-labelledby="esports"')
  })

  test('headline leaves out a mode without pr and earnings when null', () => {
    const rankings = [{ mode: '1v1' as const, rank: 4, region: 'EU', gold: 0, silver: 0, bronze: 0, top8: 2 }]
    const html = render(profile({ earnings: null, rankings, results: [result()] }))

    expect(html).toContain('PR 4')
    expect(html).toContain('EU 1v1')
    expect(html).not.toContain('2v2')
    expect(html).not.toContain('earned')
  })

  test('the headline shows both power rankings and the earnings', () => {
    const html = render(profile())

    expect(html).toContain('PR 1')
    expect(html).toContain('PR 2')
    expect(html).toContain('$90.9K')
  })

  test('with a mode picked the headline only has the power ranking of that mode', () => {
    const html = render(profile({ results: [...manyFinishes('1v1'), ...manyFinishes('2v2')] }))

    expect(html).toContain('PR 1')
    expect(html).not.toContain('PR 2')
  })

  test('the headline stays in the document while the section is collapsed', () => {
    const html = render(profile())
    const bodyAt = html.indexOf('data-collapse-body')

    expect(html).toContain('aria-expanded="false"')
    expect(html.indexOf('PR 1')).toBeGreaterThan(-1)
    expect(html.indexOf('PR 1')).toBeLessThan(bodyAt)
    expect(html.indexOf('$90.9K')).toBeLessThan(bodyAt)
  })
})

describe('finish parts', () => {
  test('every place falls in one part, and empty parts are left out', () => {
    const counts = finishParts(manyFinishes()).map(({ label, results }) => [label, results.length])

    expect(counts).toEqual([
      ['1st', 3],
      ['2nd', 1],
      ['3rd', 1],
      ['4–8th', 2],
      ['9–32nd', 2],
      ['33rd+', 3],
    ])

    expect(finishParts([finish('only', 5)]).map(({ label }) => label)).toEqual(['4–8th'])
  })

  test('the better place leads, then the bigger event, then the newer one', () => {
    const results = [
      finish('fifth', 5, { importance: 200 }),
      finish('old-cup', 1, { importance: 80, startTime: 100 }),
      finish('new-cup', 1, { importance: 80, startTime: 200 }),
      finish('unscored', 1, { startTime: 300 }),
      finish('champs', 1, { importance: 120, startTime: 50 }),
    ]

    expect(results.toSorted(bestFirst).map(({ title }) => title)).toEqual([
      'champs',
      'new-cup',
      'old-cup',
      'unscored',
      'fifth',
    ])
  })
})

describe('esports results', () => {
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

  // the names of opponents are links, so the section renders inside a small router
  async function renderResults(results: EsportsResult[]) {
    const element = <EsportsSection esports={profile({ results })} />
    const rootRoute = createRootRoute({ component: () => element })
    const router = createRouter({ routeTree: rootRoute, history: createMemoryHistory({ initialEntries: ['/'] }) })

    await router.load()
    await act(async () => root.render(<RouterProvider router={router} />))
  }

  function button(text: string): HTMLButtonElement | undefined {
    return [...container.querySelectorAll('button')].find(({ textContent }) => textContent?.includes(text))
  }

  async function click(text: string) {
    const target = button(text)

    if (!target) {
      throw new Error(`click "${text}": it is not on the page`)
    }

    await act(async () => target.click())
  }

  const rowCount = () => container.querySelectorAll('[aria-label="Results"] > li').length
  const setCells = () => [...container.querySelectorAll('[aria-label="Sets"] > li')]

  test('the bar starts closed, and a part opens and closes its results', async () => {
    await renderResults(manyFinishes())
    expect(rowCount()).toBe(0)

    await click('3 1st')
    expect(rowCount()).toBe(3)
    expect(button('3 1st')?.getAttribute('aria-expanded')).toBe('true')

    await click('2 9–32nd')
    expect(rowCount()).toBe(2)

    await click('2 9–32nd')
    expect(rowCount()).toBe(0)
  })

  test('fewer than 12 events are listed without a bar', async () => {
    await renderResults(manyFinishes().slice(0, 7))

    expect(rowCount()).toBe(7)
    expect(button('3 1st') === undefined).toBe(true)
  })

  test('few events in both modes share a list that names the mode', async () => {
    await renderResults([finish('solo', 1), finish('duo', 2, { mode: '2v2' })])

    expect(rowCount()).toBe(2)
    expect(container.textContent).toContain('2026 · 1v1')
    expect(container.textContent).toContain('2026 · 2v2')
    expect(container.querySelector('[aria-label="Esports mode"]') === null).toBe(true)
  })

  test('starts on the mode with enough events for a bar, and the other one is a click away', async () => {
    await renderResults([finish('solo', 1), ...manyFinishes('2v2')])
    expect(rowCount()).toBe(0)

    await click('1v1')
    expect(rowCount()).toBe(1)
    expect(container.textContent).toContain('solo')
  })

  test('the official filter counts only official events and keeps the bar', async () => {
    const community = manyFinishes().map((each) => ({ ...each, id: `community-${each.id}`, isOfficial: false }))

    await renderResults([...community, finish('champs', 1), finish('bcx', 5)])
    expect(button('4 1st') === undefined).toBe(false)

    await click('Official')
    expect(button('Official')?.getAttribute('aria-pressed')).toBe('true')
    expect(button('1 1st') === undefined).toBe(false)
    expect(button('33rd+') === undefined).toBe(true)

    await click('1 1st')
    expect(rowCount()).toBe(1)
    expect(container.textContent).toContain('champs')
  })

  test('a part the filter takes away leaves no other part dimmed', async () => {
    const community = manyFinishes().map((each) => ({ ...each, id: `community-${each.id}`, isOfficial: false }))

    await renderResults([...community, finish('champs', 1)])
    await click('3 33rd+')
    expect(button('4 1st')?.className).toContain('opacity-35')

    await click('Official')
    expect(rowCount()).toBe(0)
    expect(button('1 1st')?.className).not.toContain('opacity-35')
  })

  test('no official filter when it would change nothing', async () => {
    await renderResults(manyFinishes())

    expect(button('Official') === undefined).toBe(true)
  })

  test('five results first, the rest behind a button', async () => {
    await renderResults(Array.from({ length: 9 }, (_, index) => finish(`event-${index}`, 1)))
    expect(rowCount()).toBe(5)

    const more = button('more')

    expect(more?.getAttribute('aria-label')).toBe('Show 4 more')
    expect(more?.getAttribute('aria-expanded')).toBe('false')

    await click('+4more')
    expect(rowCount()).toBe(9)
    expect(more?.getAttribute('aria-expanded')).toBe('true')
    // the sixth row, the first one the button brought
    expect(document.activeElement?.textContent).toContain('event-5')
  })

  test('folding the results brings the short list back into view', async () => {
    await renderResults(Array.from({ length: 9 }, (_, index) => finish(`event-${index}`, 1)))
    const rowsAtScroll: number[] = []

    const scroll = spyOn(HTMLElement.prototype, 'scrollIntoView').mockImplementation(() => {
      rowsAtScroll.push(rowCount())
    })

    await click('+4more')
    expect(rowsAtScroll).toEqual([])

    await click('Show less')
    expect(rowsAtScroll).toEqual([5])
    scroll.mockRestore()
  })

  test('a button for only one or two more is not worth it', async () => {
    await renderResults(Array.from({ length: 7 }, (_, index) => finish(`event-${index}`, 1)))

    expect(rowCount()).toBe(7)
    expect(button('more') === undefined).toBe(true)
  })

  test('a result opens its sets, one result at a time', async () => {
    const lostSet: EsportsSet = {
      ...playedSet,
      id: 'set-2',
      isWin: false,
      score: '1-3',
      opponents: [{ brawlhallaId: null, name: 'Stranger' }],
    }

    await renderResults([finish('first-event', 1, { sets: [playedSet, lostSet] }), finish('second-event', 2)])
    await click('first-event')

    expect(setCells().map(({ textContent }) => textContent)).toEqual(['Won 3–1Rival', 'Lost 1–3Stranger'])
    expect(setCells()[0]?.querySelector('a')?.getAttribute('href')).toBe('/player/42')
    expect(setCells()[1]?.querySelector('a') === null).toBe(true)

    await click('second-event')
    expect(setCells().length).toBe(1)
  })

  test('a result without sets does not open', async () => {
    await renderResults([unplayed])

    expect(container.textContent).toContain('Dark Harvest')
    expect(button('Dark Harvest') === undefined).toBe(true)
  })

  test('a player who never showed up has DQ and no sets to open', async () => {
    const missedSet: EsportsSet = { ...playedSet, isWin: false, isForfeit: true, score: 'DQ' }

    await renderResults([finish('missed', 97, { sets: [missedSet], setRecord: null })])

    expect(container.textContent).toContain('DQ')
    expect(button('missed') === undefined).toBe(true)
  })

  test('pointing at a part shows its best three events', async () => {
    await renderResults(Array.from({ length: 12 }, (_, index) => finish(`event-${index}`, 1, { importance: index })))

    await act(async () => {
      button('12 1st')?.focus()
      await Bun.sleep(200)
    })

    const card = container.querySelector('[data-tile-card]')

    expect([...(card?.querySelectorAll('li') ?? [])].map(({ textContent }) => textContent)).toEqual([
      '1stevent-112026',
      '1stevent-102026',
      '1stevent-92026',
    ])

    expect(card?.textContent).toContain('Click for all 12')
  })
})

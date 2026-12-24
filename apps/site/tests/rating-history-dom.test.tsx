import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from 'bun:test'
import type { MatchSummaryContract, PlayerHistoryContract } from '@brawltome/contracts'
import { GlobalRegistrator } from '@happy-dom/global-registrator'
import { createMemoryHistory, createRouter, RouterContextProvider } from '@tanstack/react-router'
import { act, useRef } from 'react'
import type { Root } from 'react-dom/client'
import { createRoot } from 'react-dom/client'
import { useMatchPages } from '../src/components/matches/list/use-match-pages'
import { MatchList } from '../src/components/player/history/MatchList'
import { matchesOfMode, playerMatches } from '../src/components/player/history/player-matches'
import { RatingHistory } from '../src/components/player/history/RatingHistory'
import { routeTree } from '../src/routeTree.gen'
import { chartPoint, ladderPoint, ladderSeason, matchOf, soloQueue, teamWith } from './history-samples'

let root: Root
let router: ReturnType<typeof createRouter>
let container: HTMLElement

beforeAll(() => {
  GlobalRegistrator.register({ url: 'https://brawltome.app/player/7' })
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
})

afterAll(async () => {
  await GlobalRegistrator.unregister()
})

beforeEach(() => {
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
  router = createRouter({ routeTree, history: createMemoryHistory({ initialEntries: ['/player/7'] }) })
})

afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
})

const ratings = [
  chartPoint('2026-12-20T18:00:00.000Z', 5, 1700),
  chartPoint('2026-12-20T22:00:00.000Z', 15, 1740),
  chartPoint('2026-12-22T18:00:00.000Z', 25, 1720),
]

const teamSeason = ladderSeason(43, [
  teamWith(8, 'Eight', [
    ladderPoint('2026-12-20T18:00:00.000Z', 10, 1500),
    ladderPoint('2026-12-21T18:00:00.000Z', 14, 1530),
  ]),
])

const duels = ['2026-12-22T17:00:00.000Z', '2026-12-20T21:00:00.000Z', '2026-12-20T20:00:00.000Z', null, null].map(
  (playedAt, index) => matchOf({ id: `duel-${index}`, playedAt, sides: [[7], [20]] }),
)

type Shown = {
  history?: typeof ratings
  ladderSeasons?: PlayerHistoryContract[]
  matches?: MatchSummaryContract[]
}

// the matches link to their pages, so the section renders inside a router
async function show({ history = [], ladderSeasons = [], matches = [] }: Shown) {
  const section = (
    <RatingHistory
      playerId={7}
      history={history}
      seasonStarts={[
        { season: 42, startsAt: '2026-09-23T14:00:00.000Z' },
        { season: 43, startsAt: '2026-12-16T14:00:00.000Z' },
      ]}
      ladderSeasons={ladderSeasons}
      matches={{ matches, nextCursor: null }}
      loadedAt="2026-12-23T12:00:00.000Z"
    />
  )

  await act(async () => root.render(<RouterContextProvider router={router}>{section}</RouterContextProvider>))
}

type Page = { matches: MatchSummaryContract[]; nextCursor: string | null }

// the 1v1 matches of a list whose pages also have others
function DuelList({ first, pages }: { first: Page; pages: Page[] }) {
  const listElement = useRef<HTMLUListElement>(null)
  const loaded = useMatchPages(first, async (cursor) => pages[cursor === 'page-2' ? 0 : 1] ?? first, listElement)
  const matches = matchesOfMode(playerMatches(loaded.list.matches, 7, []), '1v1', first.matches.length)

  return (
    <MatchList
      matches={matches}
      isOfAllModes={false}
      part={null}
      onShowAll={() => {}}
      pages={loaded.list.nextCursor === null ? null : loaded}
      listElement={listElement}
      now={new Date('2026-12-23T12:00:00.000Z')}
    />
  )
}

async function click(text: string) {
  const button = [...container.querySelectorAll('button')].find((each) => each.textContent?.trim() === text)

  if (!button) {
    throw new Error(`find the button "${text}": the page has none`)
  }

  await act(async () => button.click())
}

function seasonRow(title: string): HTMLButtonElement {
  const row = [...container.querySelectorAll<HTMLButtonElement>('[aria-label="Seasons"] button')].find((each) =>
    each.textContent?.includes(title),
  )

  if (!row) {
    throw new Error(`find the row of "${title}": the list has none`)
  }

  return row
}

function listedSeason(title: string): HTMLElement {
  const item = [...container.querySelectorAll<HTMLElement>('[aria-label="Seasons"] > li')].find((each) =>
    each.textContent?.includes(title),
  )

  if (!item) {
    throw new Error(`find "${title}" in the list of seasons: it has none`)
  }

  return item
}

const longerThanMouseRestMs = 200

async function restMouseOn(element: Element) {
  await act(async () => {
    element.dispatchEvent(new PointerEvent('pointerover', { pointerType: 'mouse', bubbles: true }))
    await Bun.sleep(longerThanMouseRestMs)
  })
}

async function tap(element: Element) {
  await act(async () => {
    element.dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'touch', bubbles: true }))
  })

  await act(async () => {
    element.dispatchEvent(new PointerEvent('pointerup', { pointerType: 'touch', bubbles: true }))
  })

  await act(async () => {
    element.dispatchEvent(new MouseEvent('click', { bubbles: true }))
  })
}

function shownMatches(): Array<string | null> {
  return [...container.querySelectorAll('[data-match]')].map((row) => row.getAttribute('data-match'))
}

function hasGraph(): boolean {
  return container.querySelector('[role="slider"]') !== null
}

describe('the history of a player', () => {
  test('opens on 1v1 and changes to their best team', async () => {
    await show({ history: ratings, ladderSeasons: [teamSeason] })

    expect(container.textContent).not.toContain('With Eight')

    await click('2v2')

    expect(container.textContent).toContain('With Eight')
  })

  test('names solo queue when they have no other mode', async () => {
    const ladder = soloQueue([
      ladderPoint('2026-12-21T18:00:00.000Z', 13, 1400),
      ladderPoint('2026-12-22T18:00:00.000Z', 20, 1430),
    ])

    await show({ ladderSeasons: [ladderSeason(43, [ladder])] })

    expect(container.querySelector('fieldset')).toBeNull()
    expect(container.textContent).toContain('Solo queue')
  })

  test('opens on the mode that has a graph', async () => {
    const seenOnce = soloQueue([ladderPoint('2026-12-22T18:00:00.000Z', 13, 1400)])

    await show({ ladderSeasons: [ladderSeason(43, [seenOnce, ...teamSeason.ladders])] })

    expect(hasGraph()).toBe(true)
    expect(container.textContent).toContain('With Eight')
  })

  test('a ladder seen once has its rating and no graph', async () => {
    await show({ ladderSeasons: [ladderSeason(43, [soloQueue([ladderPoint('2026-12-22T18:00:00.000Z', 13, 1400)])])] })

    expect(hasGraph()).toBe(false)
    expect(container.textContent).toContain('1,400')
  })

  test('a season of 1v1 that was seen once has a row with its record, and a tap only shows its peak', async () => {
    await show({ history: [chartPoint('2026-11-28T02:00:00.000Z', 61, 2521, 53), ...ratings] })

    const seenOnce = seasonRow('Season 42')

    expect(seenOnce.textContent).toContain('2,521 peak53W 8L 86.9%')
    expect(seenOnce.getAttribute('aria-label')).toContain('no graph')
    expect(seenOnce.hasAttribute('aria-pressed')).toBe(false)

    await act(async () => seenOnce.click())

    expect(container.querySelector('.chart-label')?.textContent).toBe('Season 42 · 2,521 peak · no graph')
    expect(seasonRow('Season 43').getAttribute('aria-pressed')).toBe('true')

    await act(async () => seasonRow('Season 43').click())

    expect(container.querySelector('.chart-label')).toBeNull()
  })

  test('sums up the open season over its graph', async () => {
    await show({ history: ratings })

    expect(container.textContent).toContain('1,700 to 1,720 Elo +20 20 games, 20 – 22 Dec')
  })

  test('every season in the list has its record', async () => {
    await show({
      history: [
        chartPoint('2026-11-28T02:00:00.000Z', 61, 2521, 53),
        ...ratings.slice(0, 2),
        chartPoint('2026-12-22T18:00:00.000Z', 25, 1720, 15),
      ],
    })

    expect(seasonRow('Season 43').textContent).toContain('15W 10L 60.0%')
  })

  test('draws another season over the graph, and only the peak of one without a graph', async () => {
    const november = ratings.map((point) => ({ ...point, recordedAt: point.recordedAt.replace('-12-', '-11-') }))

    await show({ history: [...november, ...ratings] })
    await restMouseOn(listedSeason('Season 42'))

    expect(container.querySelector('.chart-label')?.textContent).toBe('Season 42')
    expect(container.querySelector('.chart-label svg')).not.toBeNull()

    await show({ history: [chartPoint('2026-11-28T02:00:00.000Z', 61, 2521, 53), ...ratings] })

    expect(container.querySelector('.chart-label')?.textContent).toBe('Season 42 · 2,521 peak · no graph')
    expect(container.querySelector('.chart-label svg')).toBeNull()
  })

  test('names the team of another season when it was another one', async () => {
    const lastTeam = teamWith(9, 'Nine', [ladderPoint('2026-11-28T02:00:00.000Z', 30, 1600)])

    await show({ ladderSeasons: [teamSeason, ladderSeason(42, [lastTeam])] })
    await restMouseOn(listedSeason('Season 42'))

    expect(container.querySelector('.chart-label')?.textContent).toBe('Season 42 · 1,600 peak · no graphWith Nine')
  })

  test('stops comparing when another mode is opened or something else is tapped', async () => {
    const lastTeam = teamWith(8, 'Eight', [ladderPoint('2026-11-28T02:00:00.000Z', 30, 1600)])
    const november = chartPoint('2026-11-28T02:00:00.000Z', 61, 2521, 53)

    await show({ history: [november, ...ratings], ladderSeasons: [teamSeason, ladderSeason(42, [lastTeam])] })
    await act(async () => seasonRow('Season 42').click())

    expect(container.querySelector('.chart-label')).not.toBeNull()

    await click('2v2')

    expect(container.querySelector('.chart-label')).toBeNull()

    await act(async () => seasonRow('Season 42').click())
    await tap(document.body)

    expect(container.querySelector('.chart-label')).toBeNull()
  })

  test('names no team over seasons without a graph that were with others', async () => {
    const seenOnce = [
      ladderSeason(43, [teamWith(8, 'Eight', [ladderPoint('2026-12-22T18:00:00.000Z', 14, 1530)])]),
      ladderSeason(42, [teamWith(9, 'Nine', [ladderPoint('2026-11-28T02:00:00.000Z', 30, 1600)])]),
    ]

    await show({ ladderSeasons: seenOnce })

    expect(container.textContent).not.toContain('With Eight')

    await show({ ladderSeasons: seenOnce.slice(0, 1) })

    expect(container.textContent).toContain('With Eight')
  })

  test('a season seen twice without a game in between has no graph', async () => {
    const seenTwice = ['2026-12-22T18:00:00.000Z', '2026-12-23T09:00:00.000Z'].map((at) => chartPoint(at, 12, 2409))

    await show({ history: seenTwice })

    expect(hasGraph()).toBe(false)
    expect(listedSeason('Season 43').textContent).toContain('2,409 peak')
  })

  test('opens on the newest season with a graph', async () => {
    const lastSeason = ratings.map((point) => ({
      ...point,
      recordedAt: point.recordedAt.replace('-12-', '-11-'),
    }))

    await show({ history: [...lastSeason, chartPoint('2026-12-22T18:00:00.000Z', 3, 1400)] })

    expect(hasGraph()).toBe(true)
    expect(seasonRow('Season 42').getAttribute('aria-pressed')).toBe('true')
  })

  test('lists the seasons side by side when none has a graph', async () => {
    const [lastSeason, thisSeason] = [
      chartPoint('2026-11-28T02:00:00.000Z', 61, 2521, 53),
      chartPoint('2026-12-22T18:00:00.000Z', 3, 1400, 2),
    ]

    await show({ history: [lastSeason, thisSeason] })

    expect(hasGraph()).toBe(false)
    expect(listedSeason('Season 43').textContent).toContain('1,400 peak2W 1L')
    expect(listedSeason('Season 42 · Best').textContent).toContain('2,521 peak53W 8L')
  })

  test('says how many seasons are further down the list', async () => {
    const seasons = [43, 44, 45, 46, 47, 48, 49].map((season) => ladderSeason(season, teamSeason.ladders))

    await show({ ladderSeasons: seasons })

    expect(container.querySelector('[aria-label="Seasons"]')?.children).toHaveLength(7)
    expect(container.textContent).toContain('3 older seasons')
  })

  test('is left out when nothing is known', async () => {
    await show({})

    expect(container.querySelector('section')).toBeNull()
  })
})

describe('the days of the graph', () => {
  async function press(key: string) {
    const graph = container.querySelector('[role="slider"]')

    await act(async () => graph?.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true })))
  }

  test('are read with the arrow keys, and Enter shows their matches', async () => {
    await show({ history: ratings, matches: duels })
    await press('ArrowLeft')
    await press('ArrowLeft')

    const graph = container.querySelector('[role="slider"]')

    expect(graph?.getAttribute('aria-valuetext')).toStartWith('20 Dec, 1,740 Elo, +40')

    await press('Enter')

    expect(shownMatches()).toEqual(['duel-1', 'duel-2'])

    await press('Enter')

    expect(shownMatches()).toHaveLength(3)
  })

  test('show their card on the first tap and their matches on the second', async () => {
    await show({ history: ratings, matches: duels })

    const graph = container.querySelector('[role="slider"]') as Element

    await tap(graph)

    expect(graph.textContent).toContain('Tap again to see the matches')
    expect(shownMatches()).toHaveLength(3)

    await tap(graph)

    expect(shownMatches()).toEqual(['duel-0'])
  })

  test('show when the card itself is tapped, which stands over other days or seasons', async () => {
    await show({ history: ratings, matches: duels })

    const graph = container.querySelector('[role="slider"]') as Element

    await tap(graph)

    const card = graph.querySelector('[data-part-card]') as Element

    expect(card.className).not.toContain('pointer-events-none')

    await tap(card)

    expect(shownMatches()).toEqual(['duel-0'])
  })

  test('go back to all matches when their count is clicked again', async () => {
    await show({ history: ratings, matches: duels })

    const counts = container.querySelectorAll<HTMLButtonElement>('[aria-label="2 matches, 20 Dec"]')

    // one for each width of the graph
    expect(counts).toHaveLength(4)

    for (const count of counts) {
      await act(async () => count.click())
      expect(shownMatches()).toEqual(['duel-1', 'duel-2'])

      await act(async () => count.click())
      expect(shownMatches()).toHaveLength(3)
    }
  })
})

describe('the matches under the graph', () => {
  test('are three until more are asked for', async () => {
    await show({ history: ratings, matches: duels })

    expect(shownMatches()).toEqual(['duel-0', 'duel-1', 'duel-2'])

    await click('Show more')

    expect(shownMatches()).toHaveLength(5)
  })

  test('say so when they are of all modes', async () => {
    await show({ history: ratings, ladderSeasons: [teamSeason], matches: duels })

    expect(container.textContent).not.toContain('All modes')

    await click('2v2')

    expect(container.textContent).toContain('MatchesAll modes')
  })

  test('are those of the picked days until all are asked for', async () => {
    await show({ history: ratings, matches: duels })
    await click('2 matches')

    expect(shownMatches()).toEqual(['duel-1', 'duel-2'])

    await click('Show all')

    expect(shownMatches()).toHaveLength(3)
  })

  test('stay those of the picked days when newer data comes in', async () => {
    await show({ history: ratings, matches: duels })
    await click('2 matches')

    const newer = [...ratings, chartPoint('2026-12-23T11:00:00.000Z', 35, 1760)]

    await show({ history: newer, matches: duels })

    expect(shownMatches()).toEqual(['duel-1', 'duel-2'])
  })

  test('come from page after page until there is one more to show', async () => {
    const doubles = matchOf({
      id: 'doubles',
      sides: [
        [7, 8],
        [20, 21],
      ],
    })

    const pages = [
      { matches: [doubles], nextCursor: 'page-3' },
      { matches: [matchOf({ id: 'found', sides: [[7], [20]] })], nextCursor: null },
    ]

    await act(async () =>
      root.render(
        <RouterContextProvider router={router}>
          <DuelList first={{ matches: duels.slice(0, 3), nextCursor: 'page-2' }} pages={pages} />
        </RouterContextProvider>,
      ),
    )

    await click('Show more')

    expect(shownMatches()).toEqual(['duel-0', 'duel-1', 'duel-2', 'found'])
  })

  test('show for a player without a rating', async () => {
    await show({ matches: duels })

    expect(hasGraph()).toBe(false)
    expect(shownMatches()).toHaveLength(3)
  })
})

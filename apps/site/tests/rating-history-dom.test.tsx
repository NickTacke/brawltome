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
      seasonStarts={[{ season: 43, startsAt: '2026-12-16T14:00:00.000Z' }]}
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

function shownMatches(): Array<string | null> {
  return [...container.querySelectorAll('[data-match]')].map((row) => row.getAttribute('data-match'))
}

function hasGraph(): boolean {
  return container.querySelector('[role="slider"]') !== null
}

describe('the history of a player', () => {
  test('opens on 1v1 and changes to their best team', async () => {
    await show({ history: ratings, ladderSeasons: [teamSeason] })

    expect(container.textContent).not.toContain('with Eight')

    await click('2v2')

    expect(container.textContent).toContain('Best team, with Eight')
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
    expect(container.textContent).toContain('Best team, with Eight')
  })

  test('a ladder seen once has its rating and no graph', async () => {
    await show({ ladderSeasons: [ladderSeason(43, [soloQueue([ladderPoint('2026-12-22T18:00:00.000Z', 13, 1400)])])] })

    expect(hasGraph()).toBe(false)
    expect(container.textContent).toContain('1,400')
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

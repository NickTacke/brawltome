import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from 'bun:test'
import type { MatchSummaryContract, PlayerHistoryContract } from '@brawltome/contracts'
import { GlobalRegistrator } from '@happy-dom/global-registrator'
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router'
import { act } from 'react'
import type { Root } from 'react-dom/client'
import { createRoot } from 'react-dom/client'
import { RatingHistory } from '../src/components/player/history/RatingHistory'
import { chartPoint, ladderPoint, ladderSeason, matchOf, soloQueue, teamWith } from './history-samples'

let root: Root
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

// the matches link to their pages, so the section renders inside a small router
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

  const rootRoute = createRootRoute({ component: () => section })
  const router = createRouter({ routeTree: rootRoute, history: createMemoryHistory({ initialEntries: ['/player/7'] }) })

  await router.load()
  await act(async () => root.render(<RouterProvider router={router} />))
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

  test('show for a player without a rating', async () => {
    await show({ matches: duels })

    expect(hasGraph()).toBe(false)
    expect(shownMatches()).toHaveLength(3)
  })
})

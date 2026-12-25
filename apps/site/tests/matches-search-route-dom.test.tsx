import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, mock, spyOn, test } from 'bun:test'
import { GlobalRegistrator } from '@happy-dom/global-registrator'
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
} from '@tanstack/react-router'
import { act } from 'react'
import type { Root } from 'react-dom/client'
import { createRoot } from 'react-dom/client'
import type { ListFilter, ListMatch, MatchesPage } from '../src/components/matches/matches-model'

const loadedAt = '2026-12-22T12:00:00.000Z'

function matchOf(id: string): ListMatch {
  const player = {
    team: 0,
    legendId: 3,
    legendName: 'Ember',
    legendKey: 'ember',
    kos: 1,
    damageDealt: 250,
    score: null,
  }

  return {
    id,
    patch: '11.02',
    mapName: 'Mishima Dojo',
    modeName: 'Stock',
    isRanked: true,
    isCustom: false,
    queue: 'ranked',
    hasTeams: false,
    stocks: 3,
    durationMs: 90_000,
    parsedAt: loadedAt,
    mapPictureUrl: null,
    players: [
      { ...player, slot: 1, brawlhallaId: 1001, name: 'Kelpo', deaths: 1, isWinner: true },
      { ...player, slot: 2, brawlhallaId: 1002, name: 'Bravo', deaths: 3, isWinner: false },
    ],
  }
}

function pageFor({ q }: ListFilter): MatchesPage {
  const matches = [matchOf(q ? `found-${q}` : 'any')]

  return { kind: 'signedOut', signInUrl: '', recent: { matches, nextCursor: 'after-first' }, loadedAt }
}

const server = await import('../src/server/replays')
const getMatchesPage = mock(async ({ data }: { data: ListFilter }) => pageFor(data))

const getMoreMatches = mock(async (_: { data: ListFilter & { list: string; cursor: string } }) => ({
  matches: [matchOf('later')],
  nextCursor: null,
}))

await mock.module('../src/server/replays', () => ({ ...server, getMatchesPage, getMoreMatches }))

const { Route } = await import('../src/routes/matches')

let root: Root
let container: HTMLElement
let router: ReturnType<typeof createTestRouter>

function createTestRouter(address: string) {
  const rootRoute = createRootRoute({ component: Outlet })
  const matches = Route.update({ id: '/matches', path: '/matches', getParentRoute: () => rootRoute } as never)
  const match = createRoute({ path: '/match/$id', getParentRoute: () => rootRoute, component: () => 'One match' })

  return createRouter({
    routeTree: rootRoute.addChildren([matches as never, match]),
    history: createMemoryHistory({ initialEntries: [address] }),
  })
}

beforeAll(() => {
  GlobalRegistrator.register()
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
})

afterAll(async () => {
  await GlobalRegistrator.unregister()
})

beforeEach(() => {
  getMatchesPage.mockClear()
  getMoreMatches.mockClear()
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})

afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
})

async function settle(): Promise<void> {
  await act(async () => {
    await Bun.sleep(20)
  })
}

async function open(address: string): Promise<void> {
  router = createTestRouter(address)

  await act(async () => root.render(<RouterProvider router={router as never} />))
  await settle()
}

async function goTo(address: string): Promise<void> {
  await act(async () => router.history.push(address))
  await settle()
}

async function goBack(): Promise<void> {
  await act(async () => router.history.back())
  await settle()
}

async function press(label: string): Promise<void> {
  const button = [...container.querySelectorAll('button')].find((candidate) => candidate.textContent === label)

  if (!button) {
    throw new Error(`press ${label}: no such button on the page`)
  }

  await act(async () => button.click())
  await settle()
}

const shownIds = () => [...container.querySelectorAll('[data-match]')].map((line) => line.getAttribute('data-match'))

describe('the matches page at an address with a search', () => {
  test('asks for what the address says, and has its text in the field', async () => {
    await open('/matches?q=kelpo&queue=2v2')

    expect(getMatchesPage.mock.calls).toEqual([[{ data: { queue: '2v2', q: 'kelpo' } }]])
    expect(shownIds()).toEqual(['found-kelpo'])
    expect(container.querySelector('input')?.value).toBe('kelpo')
    expect(container.querySelector('[role="status"]')?.textContent).toBe('More than 1 matches found')
  })

  test('asks again when the text changes', async () => {
    await open('/matches?q=kel')
    await act(async () => router.history.push('/matches?q=kelpo'))
    await settle()

    expect(shownIds()).toEqual(['found-kelpo'])
  })

  test('has Show more read on in the same search, and drops those pages with it', async () => {
    await open('/matches?q=kelpo&queue=2v2')

    const showMore = [...container.querySelectorAll('button')].find((button) => button.textContent === 'Show more')

    await act(async () => showMore?.click())
    await settle()

    expect(getMoreMatches.mock.calls).toEqual([
      [{ data: { list: 'everyone', cursor: 'after-first', queue: '2v2', q: 'kelpo' } }],
    ])

    expect(shownIds()).toEqual(['found-kelpo', 'later'])

    await act(async () => router.history.push('/matches?q=bravo&queue=2v2'))
    await settle()

    expect(shownIds()).toEqual(['found-bravo'])
  })
})

describe('a queue or search that fails', () => {
  const failing = async () => {
    throw new Error('load recent matches: api answered 503')
  }

  test('leaves the head and the field where they are, and says so in the place of the list', async () => {
    await open('/matches')

    const field = container.querySelector('input')

    getMatchesPage.mockImplementationOnce(failing)
    await goTo('/matches?q=kelpo&queue=2v2')

    expect(container.querySelector('input')).toBe(field)
    expect(field?.value).toBe('kelpo')
    expect(container.querySelector('[aria-label="Queue"] [aria-current]')?.textContent).toBe('2v2')
    expect(container.querySelector('[role="status"]')?.textContent).toBe('The matches didn’t load')
    expect(shownIds()).toEqual([])
    expect(container.textContent).toContain('Didn’t load, try again')
  })

  test('can be asked for once more, for as long as it takes', async () => {
    await open('/matches')
    getMatchesPage.mockImplementationOnce(failing).mockImplementationOnce(failing)
    await goTo('/matches?q=kelpo')

    await press('Didn’t load, try again')
    expect(shownIds()).toEqual([])

    await press('Didn’t load, try again')
    expect(shownIds()).toEqual(['found-kelpo'])
    expect(container.querySelector('[role="status"]')?.textContent).toBe('More than 1 matches found')
  })

  test('goes away with another pick', async () => {
    await open('/matches')
    getMatchesPage.mockImplementationOnce(failing)
    await goTo('/matches?q=kelpo')
    await goTo('/matches?q=bravo')

    expect(shownIds()).toEqual(['found-bravo'])
  })

  test('leaves a list that is there already', async () => {
    await open('/matches')
    await goTo('/match/any')
    getMatchesPage.mockClear()
    getMatchesPage.mockImplementationOnce(failing)
    await goBack()

    // the router reads it again when the visitor comes back to it
    expect(getMatchesPage).toHaveBeenCalledTimes(1)
    expect(shownIds()).toEqual(['any'])
  })

  test('is the whole page’s failure when nothing was there before', async () => {
    const quiet = spyOn(console, 'error').mockImplementation(() => {})
    const quietWarning = spyOn(console, 'warn').mockImplementation(() => {})

    await open('/match/any')
    getMatchesPage.mockImplementationOnce(failing)
    await goTo('/matches')

    expect(container.querySelector('h1')).toBeNull()
    expect(container.textContent).toContain('Something went wrong')
    quiet.mockRestore()
    quietWarning.mockRestore()
  })
})

describe('back from a match', () => {
  test('the list still has the pages Show more brought', async () => {
    await open('/matches?queue=2v2')
    await press('Show more')

    getMoreMatches.mockClear()
    await goTo('/match/later')
    expect(container.textContent).toBe('One match')

    await goBack()
    expect(shownIds()).toEqual(['any', 'later'])
    expect(getMoreMatches).not.toHaveBeenCalled()
  })

  test('each step has its own list, and one opened anew starts from its first page', async () => {
    await open('/matches')
    await press('Show more')
    await goTo('/matches?q=kelpo')
    await goTo('/match/later')
    await goTo('/matches')
    expect(shownIds()).toEqual(['any'])

    await goBack()
    await goBack()
    expect(shownIds()).toEqual(['found-kelpo'])

    await goBack()
    expect(shownIds()).toEqual(['any', 'later'])
  })

  test('a long run that was unfolded still is', async () => {
    const matches = Array.from({ length: 9 }, (_, place) => matchOf(`m${place}`))
    const longRun: MatchesPage = { ...pageFor({}), recent: { matches, nextCursor: null } } as MatchesPage

    getMatchesPage.mockResolvedValueOnce(longRun).mockResolvedValueOnce(longRun)

    await open('/matches')
    expect(shownIds()).toHaveLength(5)

    await press('All 9matches')
    await goTo('/match/m8')
    await goBack()

    expect(shownIds()).toHaveLength(9)
  })

  test('a match that came in meanwhile joins the longer list', async () => {
    await open('/matches')
    await press('Show more')
    await goTo('/match/later')

    const withNew = { matches: [matchOf('new'), matchOf('any')], nextCursor: 'after-first' }

    getMatchesPage.mockResolvedValueOnce({ ...pageFor({}), recent: withNew } as MatchesPage)
    await goBack()
    await settle()

    expect(shownIds()).toEqual(['new', 'any', 'later'])
  })
})

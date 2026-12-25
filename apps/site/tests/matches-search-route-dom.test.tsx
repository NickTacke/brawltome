import { beforeEach, describe, expect, mock, spyOn, test } from 'bun:test'
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
} from '@tanstack/react-router'
import { act } from 'react'
import type { ListFilter, ListMatch, MatchesPage } from '../src/components/matches/matches-model'
import { installDomRoot } from './dom'
import { matchPlayer, matchSummary } from './match-summary'

const loadedAt = '2026-12-22T12:00:00.000Z'

function matchOf(id: string): ListMatch {
  const players = [
    matchPlayer(1001, { slot: 1, name: 'Kelpo', kos: 1, damageDealt: 250 }),
    matchPlayer(1002, { slot: 2, name: 'Bravo', kos: 1, damageDealt: 250, isWinner: false }),
  ]

  return matchSummary(id, players, { parsedAt: loadedAt })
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
const { leaveAccount } = await import('../src/components/account/leave-account')

const dom = installDomRoot()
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

beforeEach(() => {
  getMatchesPage.mockClear()
  getMoreMatches.mockClear()
})

async function settle(): Promise<void> {
  await act(async () => {
    await Bun.sleep(20)
  })
}

async function open(address: string): Promise<void> {
  router = createTestRouter(address)

  await act(async () => dom.root.render(<RouterProvider router={router as never} />))
  await settle()
}

async function goTo(address: string): Promise<void> {
  await act(async () => router.history.push(address))
  await settle()
}

// the next page is asked for, but comes only when the test says so
function holdNextAnswer(filter: ListFilter) {
  const { promise, resolve } = Promise.withResolvers<MatchesPage>()

  getMatchesPage.mockImplementationOnce(() => promise)

  return { resolve: () => resolve(pageFor(filter)) }
}

async function goBack(): Promise<void> {
  await act(async () => router.history.back())
  await settle()
}

async function press(label: string): Promise<void> {
  const button = [...dom.container.querySelectorAll('button')].find((candidate) => candidate.textContent === label)

  if (!button) {
    throw new Error(`press ${label}: no such button on the page`)
  }

  await act(async () => button.click())
  await settle()
}

const shownIds = () =>
  [...dom.container.querySelectorAll('[data-match]')].map((line) => line.getAttribute('data-match'))

describe('the matches page at an address with a search', () => {
  test('asks for what the address says, and has its text in the field', async () => {
    await open('/matches?q=kelpo&queue=2v2')

    expect(getMatchesPage.mock.calls).toEqual([[{ data: { queue: '2v2', q: 'kelpo' } }]])
    expect(shownIds()).toEqual(['found-kelpo'])
    expect(dom.container.querySelector('input')?.value).toBe('kelpo')
    expect(dom.container.querySelector('[role="status"]')?.textContent).toBe('More than 1 matches found')
  })

  test('asks again when the text changes', async () => {
    await open('/matches?q=kel')
    await act(async () => router.history.push('/matches?q=kelpo'))
    await settle()

    expect(shownIds()).toEqual(['found-kelpo'])
  })

  test('has Show more read on in the same search, and drops those pages with it', async () => {
    await open('/matches?q=kelpo&queue=2v2')

    const showMore = [...dom.container.querySelectorAll('button')].find((button) => button.textContent === 'Show more')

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

    const field = dom.container.querySelector('input')

    getMatchesPage.mockImplementationOnce(failing)
    await goTo('/matches?q=kelpo&queue=2v2')

    expect(dom.container.querySelector('input')).toBe(field)
    expect(field?.value).toBe('kelpo')
    expect(dom.container.querySelector('[aria-label="Queue"] [aria-current]')?.textContent).toBe('2v2')
    expect(dom.container.querySelector('[role="status"]')?.textContent).toBe('The matches didn’t load')
    expect(shownIds()).toEqual([])
    expect(dom.container.textContent).toContain('Didn’t load, try again')
  })

  test('can be asked for once more, for as long as it takes', async () => {
    await open('/matches')
    getMatchesPage.mockImplementationOnce(failing).mockImplementationOnce(failing)
    await goTo('/matches?q=kelpo')

    await press('Didn’t load, try again')
    expect(shownIds()).toEqual([])

    await press('Didn’t load, try again')
    expect(shownIds()).toEqual(['found-kelpo'])
    expect(dom.container.querySelector('[role="status"]')?.textContent).toBe('More than 1 matches found')
  })

  test('is not shown again once the visitor has moved on', async () => {
    await open('/matches')
    getMatchesPage.mockImplementationOnce(failing)
    await goTo('/matches?q=kelpo')
    await goTo('/match/any')

    const answer = holdNextAnswer({ q: 'kelpo' })

    await goTo('/matches?q=kelpo')
    expect(dom.container.textContent).toBe('One match')

    answer.resolve()
    await settle()
    expect(shownIds()).toEqual(['found-kelpo'])
  })

  test('leaves the way back instant after trying again', async () => {
    await open('/matches')
    getMatchesPage.mockImplementationOnce(failing)
    await goTo('/matches?q=kelpo')
    await press('Didn’t load, try again')
    await press('Show more')
    await goTo('/match/later')

    const answer = holdNextAnswer({ q: 'kelpo' })

    await goBack()
    expect(shownIds()).toEqual(['found-kelpo', 'later'])

    answer.resolve()
    await settle()
    expect(shownIds()).toEqual(['found-kelpo', 'later'])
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

  test('does not bring back the list of someone who signed out', async () => {
    const quiet = spyOn(console, 'error').mockImplementation(() => {})
    const quietWarning = spyOn(console, 'warn').mockImplementation(() => {})

    await open('/matches')
    await press('Show more')
    await goTo('/match/later')
    await act(async () => leaveAccount(router))

    getMatchesPage.mockImplementationOnce(failing)
    await goBack()

    expect(shownIds()).toEqual([])
    quiet.mockRestore()
    quietWarning.mockRestore()
  })

  test('is the whole page’s failure when nothing was there before', async () => {
    const quiet = spyOn(console, 'error').mockImplementation(() => {})
    const quietWarning = spyOn(console, 'warn').mockImplementation(() => {})

    await open('/match/any')
    getMatchesPage.mockImplementationOnce(failing)
    await goTo('/matches')

    expect(dom.container.textContent).toContain('This page couldn')

    // and it isn't shown again either
    await goTo('/match/any')

    const answer = holdNextAnswer({})

    await goTo('/matches')
    expect(dom.container.textContent).toBe('One match')

    answer.resolve()
    await settle()
    expect(shownIds()).toEqual(['any'])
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
    expect(dom.container.textContent).toBe('One match')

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

  test('the list is still there behind a text typed slowly, one step a pause', async () => {
    const text = 'crystal temple'

    await open('/matches')
    await press('Show more')

    for (let length = 1; length <= text.length; length++) {
      await goTo(`/matches?q=${text.slice(0, length)}`)
    }

    await act(async () => router.history.go(-text.length))
    await settle()

    expect(shownIds()).toEqual(['any', 'later'])
  })

  test('nothing of it is left after signing out', async () => {
    await open('/matches')
    await press('Show more')
    await goTo('/match/later')

    await act(async () => leaveAccount(router))

    const signedOut = { ...pageFor({}), recent: { matches: [matchOf('everyones')], nextCursor: null } } as MatchesPage

    const { promise, resolve } = Promise.withResolvers<MatchesPage>()

    // the page is asked for again, and what is kept would show until it comes
    getMatchesPage.mockImplementationOnce(() => promise)
    await goBack()
    expect(shownIds()).toEqual([])

    resolve(signedOut)
    await settle()
    expect(shownIds()).toEqual(['everyones'])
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

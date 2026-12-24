import { beforeEach, describe, expect, mock, test } from 'bun:test'
import { createMemoryHistory, createRootRoute, createRouter, Outlet, RouterProvider } from '@tanstack/react-router'
import { act } from 'react'
import type { ListFilter, ListMatch, MatchesPage } from '../src/components/matches/matches-model'
import { installDomRoot } from './dom'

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

const dom = installDomRoot()
let router: ReturnType<typeof createTestRouter>

function createTestRouter(address: string) {
  const rootRoute = createRootRoute({ component: Outlet })
  const matches = Route.update({ id: '/matches', path: '/matches', getParentRoute: () => rootRoute } as never)

  return createRouter({
    routeTree: rootRoute.addChildren([matches as never]),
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

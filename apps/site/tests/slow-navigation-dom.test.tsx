import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from 'bun:test'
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
import { useSlowNavigation } from '../src/components/use-slow-navigation'

const slowDelayMs = 5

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

function Board() {
  return <p>{useSlowNavigation(slowDelayMs) ? 'placeholders' : 'rows'}</p>
}

// a board whose next page, and a player page, wait until they are let through
async function showBoard() {
  let letThrough = () => {}

  const gate = new Promise<void>((resolve) => {
    letThrough = resolve
  })

  const rootRoute = createRootRoute({ component: Outlet })

  const boardRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/leaderboard',
    validateSearch: (search: Record<string, unknown>) => ({ page: Number(search.page ?? 1) }),
    loaderDeps: ({ search }) => search,
    loader: ({ deps }) => (deps.page === 1 ? undefined : gate),
    component: Board,
  })

  const playerRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/player/$id',
    loader: () => gate,
    component: () => <p>player</p>,
  })

  const router = createRouter({
    routeTree: rootRoute.addChildren([boardRoute, playerRoute]),
    history: createMemoryHistory({ initialEntries: ['/leaderboard'] }),
  })

  await router.load()
  await act(async () => root.render(<RouterProvider router={router as never} />))

  return { router, letThrough }
}

async function waitPastDelay() {
  await act(async () => {
    await Bun.sleep(slowDelayMs * 6)
  })
}

describe('useSlowNavigation', () => {
  test('a board waiting for its next page counts as slow', async () => {
    const { router, letThrough } = await showBoard()

    await act(async () => void router.navigate({ to: '/leaderboard', search: { page: 2 } }))
    await waitPastDelay()

    expect(container.textContent).toBe('placeholders')

    await act(async () => letThrough())
    await waitPastDelay()

    expect(container.textContent).toBe('rows')
  })

  test('a board keeps its rows while a player page loads', async () => {
    const { router, letThrough } = await showBoard()

    await act(async () => void router.navigate({ to: '/player/$id', params: { id: '7' } }))
    await waitPastDelay()

    expect(container.textContent).toBe('rows')

    await act(async () => letThrough())
    await waitPastDelay()

    expect(container.textContent).toBe('player')
  })
})

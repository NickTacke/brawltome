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
import { usePickedSearch } from '../src/components/leaderboard/use-picked-search'

type Search = { by?: string }

let root: Root
let container: HTMLElement
let finishLoading: () => void

function parse(search: Record<string, unknown>): Search {
  return typeof search.by === 'string' ? { by: search.by } : {}
}

// every page after the first keeps loading until the test lets it finish
function createTestRouter() {
  const rootRoute = createRootRoute({ component: Outlet })
  let loads = 0

  function load(): Promise<void> | undefined {
    loads += 1

    if (loads === 1) {
      return undefined
    }

    const { promise, resolve } = Promise.withResolvers<void>()

    finishLoading = resolve

    return promise
  }

  const board = createRoute({
    getParentRoute: () => rootRoute,
    path: '/board',
    validateSearch: parse,
    loaderDeps: ({ search }) => search,
    loader: load,
    component: function Board() {
      const shown = board.useSearch()
      const picked = usePickedSearch({ path: '/board', shown, parse })

      return <p>{`picked ${picked.by}`}</p>
    },
  })

  const guild = createRoute({
    getParentRoute: () => rootRoute,
    path: '/guild',
    loader: load,
    component: () => <p>a guild</p>,
  })

  return createRouter({
    routeTree: rootRoute.addChildren([board, guild]),
    history: createMemoryHistory({ initialEntries: ['/board?by=xp'] }),
    defaultPendingMs: 60_000,
  })
}

let router: ReturnType<typeof createTestRouter>

beforeAll(() => {
  GlobalRegistrator.register()
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
})

afterAll(async () => {
  await GlobalRegistrator.unregister()
})

beforeEach(async () => {
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
  router = createTestRouter()

  await act(async () => {
    root.render(<RouterProvider router={router as never} />)
    await Bun.sleep(20)
  })
})

afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
})

async function open(address: string) {
  await act(async () => {
    router.history.push(address)
    await Bun.sleep(20)
  })
}

describe('the picked filters of a board', () => {
  test('show what was picked while its board still loads', async () => {
    expect(container.textContent).toBe('picked xp')

    await open('/board?by=points')

    expect(router.state.status).toBe('pending')
    expect(container.textContent).toBe('picked points')
  })

  test('stay as they were while a link to another page loads', async () => {
    await open('/guild')

    expect(router.state.status).toBe('pending')
    expect(container.textContent).toBe('picked xp')

    await act(async () => {
      finishLoading()
      await Bun.sleep(20)
    })

    expect(container.textContent).toBe('a guild')
  })
})

import { afterAll, beforeAll, expect, mock, test } from 'bun:test'
import { GlobalRegistrator } from '@happy-dom/global-registrator'
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Link,
  Outlet,
  RouterProvider,
} from '@tanstack/react-router'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { getRouter } from '../src/router'

beforeAll(() => {
  GlobalRegistrator.register()
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
})

afterAll(async () => {
  await GlobalRegistrator.unregister()
})

const readBoard = mock(() => null)

function createSiteLikeRouter() {
  const rootRoute = createRootRoute({ component: Outlet })

  const start = createRoute({
    getParentRoute: () => rootRoute,
    path: '/',
    component: () => <Link to="/leaderboard">Leaderboard</Link>,
  })

  const board = createRoute({ getParentRoute: () => rootRoute, path: '/leaderboard', loader: readBoard })

  return createRouter({
    routeTree: rootRoute.addChildren([start, board]),
    history: createMemoryHistory({ initialEntries: ['/'] }),
    defaultPreload: getRouter().options.defaultPreload,
    defaultPreloadDelay: 0,
  })
}

// loading a page is several reads, which a mouse passing over a link must not cause
test('a link loads its page on a press, and nothing on a hover', async () => {
  const container = document.createElement('div')
  const root = createRoot(container)
  const router = createSiteLikeRouter()

  document.body.append(container)

  await act(async () => {
    await router.load()
    root.render(<RouterProvider router={router as never} />)
  })

  const link = container.querySelector('a')

  await act(async () => {
    link?.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }))
    link?.dispatchEvent(new FocusEvent('focusin', { bubbles: true }))
    await Bun.sleep(20)
  })

  expect(readBoard).not.toHaveBeenCalled()

  await act(async () => {
    link?.click()
    await Bun.sleep(20)
  })

  expect(readBoard).toHaveBeenCalledTimes(1)

  await act(async () => root.unmount())
})

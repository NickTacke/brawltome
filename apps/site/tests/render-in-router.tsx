import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterContextProvider,
  RouterProvider,
} from '@tanstack/react-router'
import type { ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { routeTree } from '../src/routeTree.gen'

// links build their addresses from the site's own routes, and no loader runs
export function renderWithRoutes(element: ReactNode, address = '/'): string {
  const router = createRouter({ routeTree, history: createMemoryHistory({ initialEntries: [address] }) })

  return renderToStaticMarkup(<RouterContextProvider router={router}>{element}</RouterContextProvider>)
}

// the element is the whole page, whatever the address
export async function renderAtAddress(address: string, element: ReactNode): Promise<string> {
  const rootRoute = createRootRoute({ component: () => element })
  const router = createRouter({ routeTree: rootRoute, history: createMemoryHistory({ initialEntries: [address] }) })

  await router.load()

  return renderToStaticMarkup(<RouterProvider router={router} />)
}

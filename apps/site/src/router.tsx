import { createRouter } from '@tanstack/react-router'
import { PageLoadError } from './components/page-message/LoadError'
import { NotFound } from './components/page-message/NotFound'
import { routeTree } from './routeTree.gen'

export function getRouter() {
  return createRouter({
    routeTree,
    scrollRestoration: true,
    // a hover is no sign that someone wants the page, and loading one is several reads
    defaultPreload: false,
    defaultNotFoundComponent: NotFound,
    // without it a route with no page for a failed load shows the router's own, and that one prints the error
    defaultErrorComponent: PageLoadError,
  })
}

declare module '@tanstack/react-router' {
  interface Register {
    router: ReturnType<typeof getRouter>
  }
}

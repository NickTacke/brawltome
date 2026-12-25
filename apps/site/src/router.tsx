import { createRouter } from '@tanstack/react-router'
import { NotFound } from './components/page-message/NotFound'
import { routeTree } from './routeTree.gen'

export function getRouter() {
  return createRouter({
    routeTree,
    scrollRestoration: true,
    // a hover is no sign that someone wants the page, and loading one is several reads
    defaultPreload: false,
    defaultNotFoundComponent: NotFound,
  })
}

declare module '@tanstack/react-router' {
  interface Register {
    router: ReturnType<typeof getRouter>
  }
}

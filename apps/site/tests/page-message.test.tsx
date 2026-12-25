import { describe, expect, test } from 'bun:test'
import { createMemoryHistory, createRouter, RouterContextProvider } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { LoadError } from '../src/components/page-message/LoadError'
import { NotFound, NotFoundMessage } from '../src/components/page-message/NotFound'
import { Route as GuildRoute } from '../src/routes/guild.$id'
import { Route as PlayerRoute } from '../src/routes/player.$id'
import { routeTree } from '../src/routeTree.gen'

// no load, so no route's loader runs
function renderAt(address: string, element: ReactNode): string {
  const router = createRouter({ routeTree, history: createMemoryHistory({ initialEntries: [address] }) })

  return renderToStaticMarkup(<RouterContextProvider router={router}>{element}</RouterContextProvider>)
}

function picturesOf(html: string): string[] {
  return [...html.matchAll(/ src="([^"]*)"/g)].map(([, address]) => address ?? '')
}

describe('a page that is not found', () => {
  test('says so and offers the search', () => {
    const html = renderAt('/nope', <NotFound />)

    expect(html).toContain('Page not found')
    expect(html).toContain('placeholder="Search players or guilds..."')
  })

  test('shows the picture of a legend nobody knows', () => {
    expect(picturesOf(renderAt('/nope', <NotFound />))).toEqual(['/images/legends/random.svg'])
  })

  test('names what is missing when a route knows it', () => {
    const html = renderAt('/nope', <NotFoundMessage title="Guild not found" detail="Check the ID." />)

    expect(html).toContain('Guild not found')
    expect(html).toContain('Check the ID.')
  })

  test.each([
    [PlayerRoute, 'Player not found'],
    [GuildRoute, 'Guild not found'],
  ])('%#: a route with its own message uses the same page', (route, title) => {
    const html = renderAt('/nope', createElement(route.options.notFoundComponent as () => ReactNode))

    expect(html).toContain(title)
    expect(html).toContain('placeholder="Search players or guilds..."')
  })
})

describe('a page that could not be loaded', () => {
  const page = <LoadError title="The statistics couldn't be loaded" retryHref="/stats" />

  test('offers to load it again', () => {
    const html = renderAt('/stats', page)

    expect(html).toContain('href="/stats"')
    expect(html).toContain('Try again</a>')
  })

  // the search asks the api, which is what just failed
  test('offers no search', () => {
    expect(renderAt('/stats', page)).not.toContain('<input')
  })

  // nothing the site serves means broken, and the page has to look right when only the site itself answers
  test('is words only, with nothing to fetch', () => {
    expect(renderAt('/stats', page)).not.toContain('<img')
  })
})

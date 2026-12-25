import { describe, expect, test } from 'bun:test'
import { createMemoryHistory, createRouter, RouterContextProvider } from '@tanstack/react-router'
import type { ComponentType, ReactNode } from 'react'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { LoadError } from '../src/components/page-message/LoadError'
import { NotFound, NotFoundMessage } from '../src/components/page-message/NotFound'
import { reloadAddress } from '../src/components/page-message/reload-address'
import { getRouter } from '../src/router'
import { Route as RootRoute } from '../src/routes/__root'
import { Route as GuildRoute } from '../src/routes/guild.$id'
import { Route as MatchRoute } from '../src/routes/match.$id'
import { Route as PlayerRoute } from '../src/routes/player.$id'
import { routeTree } from '../src/routeTree.gen'

// the router's own type leaves the shell out
type RootPages = { shellComponent: ComponentType<{ children: ReactNode }>; errorComponent: ComponentType }

// no load, so no route's loader runs
function renderAt(address: string, element: ReactNode): string {
  const router = createRouter({ routeTree, history: createMemoryHistory({ initialEntries: [address] }) })

  return renderToStaticMarkup(<RouterContextProvider router={router}>{element}</RouterContextProvider>)
}

// the pictures are backgrounds, on the art host under a name that ends in a part of their hash
function picturesOf(html: string): string[] {
  return [...html.matchAll(/background-image:url\(([^)]*)\)/g)].map(([, address]) => address ?? '')
}

const pictureOf = (emote: string) =>
  new RegExp(`^https://art\\.brawltome\\.app/site/ulgrim-${emote}-[0-9a-f]{16}\\.webp$`)

// the height in em a page keeps free for its picture on a wide screen, whether the picture loads or not
function pictureRoomOf(html: string): number {
  return Number(/--picture-room:([\d.]+)/.exec(html)?.[1])
}

// a phone keeps one room on every page
function phoneRoomOf(html: string): number {
  return Number(/--tallest-picture-room:([\d.]+)/.exec(html)?.[1])
}

// the height in em a picture is drawn at
function pictureHeightOf(html: string): number {
  return Number(/background-image:url\([^)]*\);width:[\d.]+em;height:([\d.]+)em/.exec(html)?.[1])
}

describe('a page that is not found', () => {
  test('says so and offers the search', () => {
    const html = renderAt('/nope', <NotFound />)

    expect(html).toContain('Page not found')
    expect(html).toContain('placeholder="Search players or guilds..."')
  })

  test('shows a legend looking for it through a telescope', () => {
    expect(picturesOf(renderAt('/nope', <NotFound />))).toEqual([expect.stringMatching(pictureOf('telescope'))])
  })

  test('names what is missing when a route knows it', () => {
    const html = renderAt('/nope', <NotFoundMessage title="Guild not found" detail="Check the ID." />)

    expect(html).toContain('Guild not found')
    expect(html).toContain('Check the ID.')
  })

  test.each([
    [PlayerRoute, 'Player not found'],
    [GuildRoute, 'Guild not found'],
    [MatchRoute, 'Match not found'],
  ])('%#: a route with its own message uses the same page', (route, title) => {
    const html = renderAt('/nope', createElement(route.options.notFoundComponent as () => ReactNode))

    expect(html).toContain(title)
    expect(html).toContain('placeholder="Search players or guilds..."')
  })
})

describe('a page that could not be loaded', () => {
  test('loads the same address again, with what was asked of it', () => {
    const html = renderAt('/matches?q=abc&queue=1v1', <LoadError title="The matches couldn't be loaded" />)

    expect(html).toContain('href="/matches?q=abc&amp;queue=1v1"')
    expect(html).toContain('Try again</a>')
  })

  // the search asks the api, which is what just failed
  test('offers no search', () => {
    expect(renderAt('/stats', <LoadError title="The statistics couldn't be loaded" />)).not.toContain('<input')
  })

  test('shows a legend lying dead', () => {
    const html = renderAt('/stats', <LoadError title="The statistics couldn't be loaded" />)

    expect(picturesOf(html)).toEqual([expect.stringMatching(pictureOf('rip'))])
  })

  // the art host can be down along with the api, and an img that fails shows a broken picture mark
  test('has no img to break when the art host is down too', () => {
    expect(renderAt('/stats', <LoadError title="The statistics couldn't be loaded" />)).not.toContain('<img')
  })
})

describe('the place of a message page', () => {
  const failed = renderAt('/stats', <LoadError title="The statistics couldn't be loaded" />)
  const missing = renderAt('/nope', <NotFound />)

  // a room higher than the picture would push the words down and leave the page off centre
  test.each([
    ['a failed load', failed],
    ['a page that is not found', missing],
  ])('%s keeps a room as high as its own picture on a wide screen', (_page, html) => {
    expect(pictureRoomOf(html)).toBeGreaterThan(0)
    expect(pictureRoomOf(html)).toBe(pictureHeightOf(html))
  })

  // its top comes from the room and not from the picture loading, so the words stand still with the art host down
  test('counts with the room, in the page and in the picture', () => {
    expect(failed).toMatch(/class="[^"]*sm:pt-\[[^"\]]*var\(--picture-room\)/)
    expect(failed).toMatch(/<div aria-hidden="true" class="[^"]*sm:h-\[[^"\]]*var\(--picture-room\)/)
  })

  // on a phone the search stays high, where what it finds fits above the keyboard
  test('keeps the room of the tallest picture on a phone, on every page', () => {
    expect(phoneRoomOf(failed)).toBe(pictureHeightOf(missing))
    expect(phoneRoomOf(missing)).toBe(pictureHeightOf(missing))
    expect(pictureHeightOf(missing)).toBeGreaterThan(pictureHeightOf(failed))
  })

  test('puts the search and the button at one distance under the words', () => {
    const wayOf = (html: string) => /<\/p><\/div><\/div><(?:a|div)[^>]*class="([^"]*)"/.exec(html)?.[1]

    expect(wayOf(failed)).toBeDefined()
    expect(wayOf(missing)).toBeDefined()
    expect(`${wayOf(failed)} ${wayOf(missing)}`).not.toMatch(/(^| )-?m[ty]-/)
  })
})

describe('the address to load again', () => {
  test('keeps the path and the search', () => {
    expect(reloadAddress('/leaderboard', '?page=3')).toBe('/leaderboard?page=3')
    expect(reloadAddress('/', '')).toBe('/')
  })

  test('never names another site', () => {
    expect(reloadAddress('//other.example/page', '')).toBe('/other.example/page')
  })
})

describe('a route without a page for a failed load', () => {
  test('gets the site-wide one, which keeps the error to itself', () => {
    const fallback = getRouter().options.defaultErrorComponent as (props: { error: Error }) => ReactNode
    const html = renderAt('/matches', createElement(fallback, { error: new Error('load matches: api answered 503') }))

    expect(html).toContain('This page couldn&#x27;t be loaded')
    expect(html).not.toContain('api answered')
  })

  // without the shell a failure of the frame would replace the document, and the page would lose its styles
  test('keeps the document when the frame around the pages fails', () => {
    const { shellComponent: Shell, errorComponent: FailedFrame } = RootRoute.options as unknown as RootPages

    const html = renderAt(
      '/stats',
      <Shell>
        <FailedFrame />
      </Shell>,
    )

    expect(html).toStartWith('<html')
    expect(html).toContain('This page couldn&#x27;t be loaded')
  })

  // the frame's own padding is gone with it, and the message would stand higher than on every other failed load
  test("keeps the frame's padding above the message when the frame fails", () => {
    const { errorComponent: FailedFrame } = RootRoute.options as unknown as RootPages

    expect(renderAt('/stats', <FailedFrame />)).toMatch(/<main class="[^"]*\bpt-7\b[^"]*\bmd:pt-10\b/)
  })
})

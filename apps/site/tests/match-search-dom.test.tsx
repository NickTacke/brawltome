import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from 'bun:test'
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
import type { ReactNode } from 'react'
import { act } from 'react'
import type { Root } from 'react-dom/client'
import { createRoot } from 'react-dom/client'
import { MatchSearch } from '../src/components/matches/search/MatchSearch'
import { useAddressText } from '../src/components/matches/search/use-address-text'
import { useTypedText } from '../src/components/matches/search/use-typed-text'

type Search = { q?: string; list?: string }
type Field = (props: { shown: string | undefined }) => ReactNode

let root: Root
let container: HTMLElement
let router: ReturnType<typeof createTestRouter>
// what the page waits for before it shows another search
let answer: Promise<void> | undefined

function parse({ q, list }: Record<string, unknown>): Search {
  return { ...(typeof q === 'string' ? { q } : {}), ...(typeof list === 'string' ? { list } : {}) }
}

function createTestRouter(address: string, Field: Field) {
  const rootRoute = createRootRoute({ component: Outlet })

  const matches = createRoute({
    getParentRoute: () => rootRoute,
    path: '/matches',
    validateSearch: parse,
    loaderDeps: ({ search: { q } }) => ({ q }),
    loader: () => answer,
    component: function Matches() {
      const { q } = matches.useSearch()

      return (
        <>
          <Field shown={q} />
          <Link to="." search={(search) => ({ ...search, list: 'older' })}>
            Older
          </Link>
          <p>{`found for ${q}`}</p>
        </>
      )
    },
  })

  const leaderboard = createRoute({
    getParentRoute: () => rootRoute,
    path: '/leaderboard',
    loader: () => answer,
    component: () => <p>the leaderboard</p>,
  })

  return createRouter({
    routeTree: rootRoute.addChildren([matches, leaderboard]),
    history: createMemoryHistory({ initialEntries: [address] }),
    defaultPendingMs: 60_000,
  })
}

beforeAll(() => {
  GlobalRegistrator.register()
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
})

afterAll(async () => {
  await GlobalRegistrator.unregister()
})

async function settle(ms = 20): Promise<void> {
  await act(async () => {
    await Bun.sleep(ms)
  })
}

beforeEach(() => {
  answer = undefined
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})

async function open(address: string, Field: Field): Promise<void> {
  router = createTestRouter(address, Field)

  await act(async () => root.render(<RouterProvider router={router as never} />))
  await settle()
}

afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
})

async function back(): Promise<void> {
  await act(async () => router.history.back())
  await settle()
}

const address = () => router.history.location.search

describe('the search field of the matches page', () => {
  function field(): HTMLInputElement {
    const input = container.querySelector('input')

    if (!input) {
      throw new Error('the page has a search field')
    }

    return input
  }

  async function press(key: string, target: EventTarget): Promise<void> {
    await act(async () => target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })))
    await settle()
  }

  test('is focused with a slash, and cleared and left with escape, which back undoes', async () => {
    await open('/matches?q=kelpo', MatchSearch)
    await press('/', document.body)
    expect(document.activeElement).toBe(field())

    await press('Escape', field())
    expect([address(), field().value]).toEqual(['', ''])
    expect(document.activeElement).not.toBe(field())

    await back()
    expect([address(), field().value]).toEqual(['?q=kelpo', 'kelpo'])
  })

  test('keeps its text when escape only drops a word still being composed', async () => {
    await open('/matches?q=kelpo', MatchSearch)
    await press('/', document.body)

    const escape = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, isComposing: true })

    await act(async () => field().dispatchEvent(escape))
    await settle()

    expect([address(), field().value]).toEqual(['?q=kelpo', 'kelpo'])
  })

  test('has a button that clears it', async () => {
    await open('/matches?q=kelpo', MatchSearch)
    await act(async () => container.querySelector('button')?.click())
    await settle()

    expect([address(), field().value]).toEqual(['', ''])
    expect(container.querySelector('button')).toBeNull()
  })
})

describe('typing in the search field', () => {
  const longerThanTypingPauseMs = 260
  let field: ReturnType<typeof useTypedText>

  function keep(latest: typeof field): void {
    field = latest
  }

  // react hears no typing in an input without a browser, so the text is given to what the field gives it to
  function TypedField({ shown }: { shown: string | undefined }) {
    const { text, search } = useAddressText(shown)

    keep(useTypedText(text, search))

    return null
  }

  async function type(text: string, pauseMs = longerThanTypingPauseMs): Promise<void> {
    await act(async () => field.type(text))
    await settle(pauseMs)
  }

  const shown = () => [address(), field.typed]

  beforeEach(() => open('/matches', TypedField))

  test('makes one step in the history of a search, however slowly it is typed', async () => {
    await type('kel')
    await type('kelpo')
    expect(shown()).toEqual(['?q=kelpo', 'kelpo'])
    expect(container.textContent).toContain('found for kelpo')

    await back()
    expect(shown()).toEqual(['', ''])
  })

  test('leaves a tab picked during a search a step of its own', async () => {
    await type('kelpo')
    await act(async () => container.querySelector('a')?.click())
    await settle()
    await type('halvard')
    expect(shown()).toEqual(['?q=halvard&list=older', 'halvard'])

    await back()
    expect(shown()).toEqual(['?q=kelpo&list=older', 'kelpo'])

    await back()
    expect(shown()).toEqual(['?q=kelpo', 'kelpo'])
  })

  test('goes on while an earlier text is still searched for', async () => {
    const { promise, resolve } = Promise.withResolvers<void>()

    answer = promise
    await type('kel')
    await type('kelpo', 0)
    await act(async () => resolve())
    await settle()
    expect(field.typed).toBe('kelpo')

    await settle(longerThanTypingPauseMs)
    expect(container.textContent).toContain('found for kelpo')
  })

  test('doesn’t bring back a visitor who left for a page that is still loading', async () => {
    const { promise, resolve } = Promise.withResolvers<void>()

    answer = promise
    await type('kel', 0)
    await act(async () => void router.navigate({ to: '/leaderboard' }))
    await settle(longerThanTypingPauseMs)
    await act(async () => resolve())
    await settle()

    expect(router.history.location.pathname).toBe('/leaderboard')
    expect(container.textContent).toBe('the leaderboard')
  })

  test('takes no more words than can be searched for', async () => {
    await type('a b c d e f g h i j k')

    expect(shown()).toEqual(['?q=a+b+c+d+e+f', 'a b c d e f'])
  })
})

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, mock, test } from 'bun:test'
import { GlobalRegistrator } from '@happy-dom/global-registrator'
import { act } from 'react'
import type { Root } from 'react-dom/client'
import { createRoot } from 'react-dom/client'

type SearchAnswer = { players: Array<{ name: string; matchedAlias: boolean }>; clans: Array<{ name: string }> }

type PendingSearch = {
  query: string
  answer: (players: string[]) => Promise<void>
  fail: () => Promise<void>
}

const searches: PendingSearch[] = []
const trackedEvents: string[] = []

function startSearch({ query }: { query: string }): Promise<SearchAnswer> {
  const { promise, resolve, reject } = Promise.withResolvers<SearchAnswer>()

  searches.push({
    query,
    answer: async (players) => {
      await act(async () => {
        resolve({ players: players.map((name) => ({ name, matchedAlias: false })), clans: [] })
        await promise
      })
    },
    fail: async () => {
      await act(async () => {
        reject(new Error(`search for ${query} failed`))
        await promise.catch(() => {})
      })
    },
  })

  return promise
}

await mock.module('../../src/lib/trpc', () => ({ trpc: { search: { local: { query: startSearch } } } }))
// the real exports stay, a module mock lasts for the rest of the test run
const analytics = await import('../../src/lib/analytics/browser')

await mock.module('../../src/lib/analytics/browser', () => ({
  ...analytics,
  track: (event: { name: string }) => trackedEvents.push(event.name),
}))

const { useLocalSearch } = await import('../../src/hooks/useLocalSearch')

type SearchProps = { query: string; isActive?: boolean; isEnabled?: boolean }

function Search({ query, isActive = true, isEnabled = true }: SearchProps) {
  const { result, isSearching } = useLocalSearch(query, 'palette', { isActive, isEnabled })
  const names = result?.players.map((player) => player.name).join(',') ?? 'none'

  return (
    <output>
      {isSearching ? 'searching' : 'idle'}|{names}|{result?.failed ? 'failed' : 'ok'}
    </output>
  )
}

let container: HTMLDivElement
let root: Root

function render(props: SearchProps): string {
  act(() => root.render(<Search {...props} />))

  return container.textContent ?? ''
}

function lastSearch(): PendingSearch {
  const search = searches.at(-1)

  if (search === undefined) {
    throw new Error('no search was sent')
  }

  return search
}

beforeAll(() => {
  GlobalRegistrator.register()
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
})

afterAll(async () => {
  await GlobalRegistrator.unregister()
})

beforeEach(() => {
  searches.length = 0
  trackedEvents.length = 0
  container = document.createElement('div')
  root = createRoot(container)
})

afterEach(() => {
  act(() => root.unmount())
})

describe('useLocalSearch', () => {
  test('sends the query and shows its answer', async () => {
    expect(render({ query: 'shadow' })).toBe('searching|none|ok')
    expect(searches.map((search) => search.query)).toEqual(['shadow'])

    await lastSearch().answer(['Shadow'])

    expect(container.textContent).toBe('idle|Shadow|ok')
    expect(trackedEvents).toEqual(['search.performed'])
  })

  test('sends nothing while disabled, such as a closed palette', () => {
    expect(render({ query: 'shadow', isEnabled: false })).toBe('idle|none|ok')
    expect(searches).toHaveLength(0)
  })

  test('ignores an answer that arrives after the query changed', async () => {
    render({ query: 'shadow' })
    const stale = lastSearch()

    render({ query: 'shadowx' })
    await stale.answer(['Shadow'])

    expect(container.textContent).toBe('searching|none|ok')
  })

  test('keeps the previous hits and reports a failed search', async () => {
    render({ query: 'shadow' })
    await lastSearch().answer(['Shadow'])

    render({ query: 'shadowx' })
    await lastSearch().fail()

    expect(container.textContent).toBe('idle|Shadow|failed')
    expect(trackedEvents).toEqual(['search.performed', 'search.failed'])
  })

  test('shows loading again when returning to an earlier query', async () => {
    render({ query: 'shadow' })
    await lastSearch().answer(['Shadow'])

    render({ query: 'shadowx' })

    expect(render({ query: 'shadow' })).toBe('searching|Shadow|ok')
    expect(searches.map((search) => search.query)).toEqual(['shadow', 'shadowx', 'shadow'])
  })

  test('clears the result when the search goes inactive', async () => {
    render({ query: 'shadow' })
    await lastSearch().answer(['Shadow'])

    expect(render({ query: 'shadow', isActive: false })).toBe('idle|none|ok')
  })
})

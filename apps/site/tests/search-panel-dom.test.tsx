import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import type { DiscoveryPlayerHitContract } from '@brawltome/contracts'
import { GlobalRegistrator } from '@happy-dom/global-registrator'
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router'
import { act } from 'react'
import type { Root } from 'react-dom/client'
import { createRoot } from 'react-dom/client'
import { SearchPanel } from '../src/components/search/SearchPanel'
import { useResultView } from '../src/components/search/use-result-view'

const quill: DiscoveryPlayerHitContract = {
  brawlhallaId: 4281946,
  name: 'Quill',
  region: 'EU',
  rating: 2000,
  viewCount: 0,
  bestLegendNameKey: null,
  matchedAlias: null,
}

const ignore = () => undefined

function Panel({ query, players }: { query: string; players: DiscoveryPlayerHitContract[] }) {
  const results = { players, guilds: [] }

  return (
    <SearchPanel
      answer={{ status: 'done', results }}
      view={useResultView(results)}
      query={query}
      onOpen={ignore}
      onOpenId={ignore}
    />
  )
}

describe('the search panel', () => {
  let root: Root
  let container: HTMLElement

  async function show(query: string, players: DiscoveryPlayerHitContract[]): Promise<void> {
    const rootRoute = createRootRoute({ component: () => <Panel query={query} players={players} /> })
    const router = createRouter({ routeTree: rootRoute, history: createMemoryHistory() })

    await router.load()
    await act(async () => root.render(<RouterProvider key={query} router={router} />))
  }

  beforeAll(() => {
    GlobalRegistrator.register()
    Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })

    container = document.createElement('div')
    document.body.append(container)
    root = createRoot(container)
  })

  afterAll(async () => {
    act(() => root.unmount())
    await GlobalRegistrator.unregister()
  })

  test('shows the id beside a player found by it', async () => {
    await show('4281946', [quill])

    expect(container.querySelector('a')?.textContent).toContain('QuillID 4281946')
  })

  test('opens the page of an id the search does not know', async () => {
    await show('User ID: 4281947', [])

    const link = container.querySelector('a')

    expect(link?.getAttribute('href')).toBe('/player/4281947')
    expect(link?.textContent).toBe('Open player 4281947')
    expect(container.textContent).not.toContain('No results')
  })

  test('offers an unknown id below the names that start with it', async () => {
    await show('42', [{ ...quill, name: '42 Quill' }])

    const links = [...container.querySelectorAll('a')].map((link) => link.getAttribute('href'))

    expect(links).toEqual(['/player/4281946', '/player/42'])
  })

  test('points to the id when a name is not found', async () => {
    await show('nobody', [])

    expect(container.querySelector('a')).toBeNull()
    expect(container.textContent).toBe('No resultsNot found? Type a Brawlhalla ID instead')
  })
})

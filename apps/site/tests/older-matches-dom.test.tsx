import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, mock, test } from 'bun:test'
import { GlobalRegistrator } from '@happy-dom/global-registrator'
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router'
import { act } from 'react'
import type { Root } from 'react-dom/client'
import { createRoot } from 'react-dom/client'
import type { MatchList, OlderMatch, Queue } from '../src/components/matches/matches-model'

type PageOfOlder = MatchList<OlderMatch>

const server = await import('../src/server/replays')
const getMoreOlderMatches = mock(async (_: { data: { cursor: string; queue?: Queue } }) => pageOf(['third'], null))

await mock.module('../src/server/replays', () => ({ ...server, getMoreOlderMatches }))

const { OlderMatches } = await import('../src/components/matches/older/OlderMatches')

let root: Root
let container: HTMLElement

beforeAll(() => {
  GlobalRegistrator.register()
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
})

afterAll(async () => {
  await GlobalRegistrator.unregister()
})

beforeEach(() => {
  getMoreOlderMatches.mockClear()
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})

afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
})

function pageOf(ids: string[], nextCursor: string | null): PageOfOlder {
  const matches = ids.map((id) => ({ id, patch: '9.05', durationMs: 60_000, players: [] }) as unknown as OlderMatch)

  return { matches, nextCursor }
}

async function show(first: PageOfOlder, queue?: Queue): Promise<void> {
  const rootRoute = createRootRoute({ component: () => <OlderMatches first={first} queue={queue} /> })
  const router = createRouter({ routeTree: rootRoute, history: createMemoryHistory({ initialEntries: ['/matches'] }) })

  await act(async () => root.render(<RouterProvider router={router as never} />))
}

const shownIds = () => [...container.querySelectorAll('[data-match]')].map((line) => line.getAttribute('data-match'))

async function showMore(): Promise<void> {
  await act(async () => container.querySelector('button')?.click())
}

describe('Show more under the older replays', () => {
  test('reads on from where the page ended, in the queue they picked', async () => {
    await show(pageOf(['first', 'second'], 'after-second'), '2v2')
    await showMore()

    expect(getMoreOlderMatches.mock.calls).toEqual([[{ data: { cursor: 'after-second', queue: '2v2' } }]])
    expect(shownIds()).toEqual(['first', 'second', 'third'])
    expect(container.querySelector('button')).toBeNull()
  })
})

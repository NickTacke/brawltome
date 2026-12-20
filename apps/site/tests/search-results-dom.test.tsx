import { afterAll, beforeAll, describe, expect, mock, test } from 'bun:test'
import { GlobalRegistrator } from '@happy-dom/global-registrator'
import { act } from 'react'
import type { Root } from 'react-dom/client'
import { createRoot } from 'react-dom/client'
import type { SearchResults } from '../src/server/search'

// the search box's answer in a browser-like dom, with the search and the reporter stubbed out

const foundResults: SearchResults = {
  players: [],
  guilds: [{ clanId: 7, clanName: 'Found', clanXp: '1000', memberCount: 3 }],
}

const searches: string[] = []

await mock.module('../src/server/search', () => ({
  searchPlayersAndGuilds: async ({ data }: { data: string }) => {
    searches.push(data)

    return foundResults
  },
}))

await mock.module('../src/components/search/tab-search-reporter', () => ({ tabSearchReporter: () => null }))

const { useSearchResults } = await import('../src/components/search/use-search-results')

type Answer = ReturnType<typeof useSearchResults>

// longer than the search waits after the last key
const pastDebounceMs = 300

// the hook's latest result, as the component last rendered it
let answer: Answer
let root: Root

function Search({ query, onRender }: { query: string; onRender: (latest: Answer) => void }) {
  onRender(useSearchResults(query))

  return null
}

function keepAnswer(latest: Answer): void {
  answer = latest
}

function type(query: string): void {
  act(() => root.render(<Search query={query} onRender={keepAnswer} />))
}

async function waitForSearch(): Promise<void> {
  await act(() => Bun.sleep(pastDebounceMs))
}

beforeAll(() => {
  GlobalRegistrator.register()
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
})

afterAll(async () => {
  await GlobalRegistrator.unregister()
})

describe('the search answer', () => {
  test('searches after typing stops, keeps results up while typing on, and clears with the text', async () => {
    root = createRoot(document.createElement('div'))
    type('ab')

    expect(answer).toEqual({ status: 'searching', results: { players: [], guilds: [] } })

    await waitForSearch()

    expect(searches).toEqual(['ab'])
    expect(answer).toEqual({ status: 'done', results: foundResults })

    type('abc')

    expect(answer).toEqual({ status: 'searching', results: foundResults })

    type('a')

    expect(answer).toEqual({ status: 'idle', results: { players: [], guilds: [] } })

    type('ab')

    expect(answer).toEqual({ status: 'searching', results: { players: [], guilds: [] } })

    act(() => root.unmount())
  })
})

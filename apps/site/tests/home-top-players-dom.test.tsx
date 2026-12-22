import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from 'bun:test'
import type { LeaderboardEntry } from '@brawltome/contracts'
import { GlobalRegistrator } from '@happy-dom/global-registrator'
import { createMemoryHistory, createRouter, RouterContextProvider } from '@tanstack/react-router'
import { act } from 'react'
import type { Root } from 'react-dom/client'
import { createRoot } from 'react-dom/client'
import { TopPlayers } from '../src/components/home/TopPlayers'
import { routeTree } from '../src/routeTree.gen'
import { leaderboardBody } from './ranking-fixtures'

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
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})

afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
})

function leader(brawlhallaId: number): LeaderboardEntry {
  const [entry] = leaderboardBody({ page: 1, entryCount: 1, totalRows: 1 }).entries
  const identity = { type: 'one-vs-one-player', player: { brawlhallaId, name: `Player${brawlhallaId}` } }

  return {
    ...entry,
    identity,
    dayChange: { placesClimbed: 0, rating: 5, wins: 13, losses: 2 },
  } as LeaderboardEntry
}

async function showBoard(entry: LeaderboardEntry): Promise<void> {
  const router = createRouter({ routeTree, history: createMemoryHistory() })

  await act(async () =>
    root.render(
      <RouterContextProvider router={router}>
        <TopPlayers entries={[entry]} filters={null} isLoading={false} isTeams={false} isRegionShown />
      </RouterContextProvider>,
    ),
  )
}

// the line under the name on a phone: the season's record, or the day's after a tap on the Elo
function phoneRecord(): string {
  const lines = [...container.querySelectorAll('a[aria-hidden="true"]')].map((line) => line.textContent ?? '')

  return lines.find((line) => /\d+W \d+L/.test(line)) ?? ''
}

describe("home's top players on a phone", () => {
  test('a day opened on one board stays closed for the leader of the next', async () => {
    await showBoard(leader(1))
    await act(async () => container.querySelector<HTMLElement>('button[aria-label*=" Elo, "]')?.click())
    expect(phoneRecord()).toContain('13W 2L in 24 h')

    // safari doesn't focus a tapped button, so nothing blurs it
    await showBoard(leader(2))
    expect(phoneRecord()).not.toContain('in 24 h')
  })
})

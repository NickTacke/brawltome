import { describe, expect, test } from 'bun:test'
import type { LeaderboardEntry } from '@brawltome/contracts'
import { createMemoryHistory, createRouter, RouterContextProvider } from '@tanstack/react-router'
import { act } from 'react'
import { TopPlayers } from '../src/components/home/TopPlayers'
import { routeTree } from '../src/routeTree.gen'
import { installDomRoot } from './dom'
import { leaderboardBody } from './ranking-fixtures'

const dom = installDomRoot()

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
    dom.root.render(
      <RouterContextProvider router={router}>
        <TopPlayers entries={[entry]} filters={null} isLoading={false} isTeams={false} isRegionShown />
      </RouterContextProvider>,
    ),
  )
}

// the line under the name on a phone: the season's record, or the day's after a tap on the Elo
function phoneRecord(): string {
  const lines = [...dom.container.querySelectorAll('a[aria-hidden="true"]')].map((line) => line.textContent ?? '')

  return lines.find((line) => /\d+W \d+L/.test(line)) ?? ''
}

describe("home's top players on a phone", () => {
  test('a day opened on one board stays closed for the leader of the next', async () => {
    await showBoard(leader(1))
    await act(async () => dom.container.querySelector<HTMLElement>('button[aria-label*=" Elo, "]')?.click())
    expect(phoneRecord()).toContain('13W 2L in 24 h')

    // safari doesn't focus a tapped button, so nothing blurs it
    await showBoard(leader(2))
    expect(phoneRecord()).not.toContain('in 24 h')
  })
})

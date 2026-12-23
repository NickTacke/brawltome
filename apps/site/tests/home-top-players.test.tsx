import { describe, expect, test } from 'bun:test'
import type { LeaderboardEntry } from '@brawltome/contracts'
import { createMemoryHistory, createRouter, RouterContextProvider } from '@tanstack/react-router'
import { renderToStaticMarkup } from 'react-dom/server'
import { TopPlayers } from '../src/components/home/TopPlayers'
import { routeTree } from '../src/routeTree.gen'
import { leaderboardBody } from './ranking-fixtures'
import { rowLinks } from './row-links'

type Shown = { changes?: Partial<LeaderboardEntry>; isRegionShown?: boolean; isLoading?: boolean }

function renderPlayers({ changes = {}, isRegionShown = true, isLoading = false }: Shown = {}): string {
  const [entry] = leaderboardBody({ page: 1, entryCount: 1, totalRows: 1 }).entries
  const entries = [{ ...entry, ...changes } as LeaderboardEntry]
  const router = createRouter({ routeTree, history: createMemoryHistory() })

  return renderToStaticMarkup(
    <RouterContextProvider router={router}>
      <TopPlayers
        entries={entries}
        filters={null}
        isLoading={isLoading}
        isTeams={false}
        isRegionShown={isRegionShown}
      />
    </RouterContextProvider>,
  )
}

describe("home's top players", () => {
  test('show the day of a player as the leaderboard does', () => {
    const html = renderPlayers({ changes: { dayChange: { placesClimbed: 2, rating: 47, wins: 13, losses: 2 } } })

    expect(html).toContain('title="Up 2 places in 24 h"')
    expect(html).toContain('+47')
    expect(html).toContain('13W 2L in 24 h')
  })

  test('open from anywhere in their row', () => {
    expect(rowLinks(renderPlayers())).toEqual(['/player/1'])
  })

  test('name the region, except on the board of one region', () => {
    expect(renderPlayers({ changes: { region: 'BRZ' } })).toContain('aria-label="Brazil"')
    expect(renderPlayers({ changes: { region: 'BRZ' }, isRegionShown: false })).not.toContain('aria-label="Brazil"')
  })

  test('mark a Valhallan, and nobody else', () => {
    expect(renderPlayers({ changes: { tier: 'Valhallan' } })).toContain('aria-label="Valhallan"')
    expect(renderPlayers({ changes: { tier: 'Diamond' } })).not.toContain('aria-label="Valhallan"')
  })

  test('hold the place of five rows while another board loads', () => {
    expect(renderPlayers({ isLoading: true }).match(/<tr class="rounded-md/g)).toHaveLength(5)
  })
})

import type { LeaderboardEntry } from '@brawltome/contracts'
import type { BoardMode, BoardRegion } from '../home/home-filters'
import { parseBoardSearch } from '../home/home-filters'
import { parsePage } from '../page-number'
import type { RankedPage } from '../ranked-page'
import type { RowKey } from './board-row'
import { parseRowKey } from './board-row'

// both are checked against the contract in the tests, the contract's schemas stay out of the browser bundle
export const lastLeaderboardPage = 500
export const defaultPageSize = 50

export type BoardPage = RankedPage<LeaderboardEntry> & { highGames: number }

export type LeaderboardSearch = { mode?: BoardMode; region?: BoardRegion; page?: number; found?: RowKey }

// defaults stay out of the address, a bare /leaderboard shows the remembered region
export function parseLeaderboardSearch(search: Record<string, unknown>): LeaderboardSearch {
  return {
    ...parseBoardSearch(search),
    page: parsePage(search.page, lastLeaderboardPage),
    found: parseRowKey(search.found),
  }
}

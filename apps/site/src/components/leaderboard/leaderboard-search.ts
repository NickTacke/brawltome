import { knownLegendKeys } from '../guild/legend-avatar-url'
import type { BoardMode, BoardRegion } from '../home/home-filters'
import { defaultMode, parseBoardSearch } from '../home/home-filters'
import { parsePage } from '../page-number'
import type { RankedPage } from '../ranked-page'
import type { BoardEntry, RowKey } from './board-row'
import { parseRowKey } from './board-row'

// both are checked against the contract in the tests, the contract's schemas stay out of the browser bundle
export const lastLeaderboardPage = 500
export const defaultPageSize = 50

export type BoardPage = RankedPage<BoardEntry> & { highGames: number }

export type LeaderboardSearch = {
  mode?: BoardMode
  region?: BoardRegion
  // by the name of its picture, like 'wu shang'
  legend?: string
  page?: number
  found?: RowKey
}

// a legend's players are only ranked in 1v1
export function parseLegend(value: unknown, mode: BoardMode): string | undefined {
  return mode === defaultMode && typeof value === 'string' && knownLegendKeys.has(value) ? value : undefined
}

// another board starts again from its first page
export function searchOfBoard(
  previous: Record<string, unknown>,
  picked: { mode?: string; region?: string; legend?: string },
): LeaderboardSearch {
  return parseLeaderboardSearch({ ...previous, ...picked, page: undefined, found: undefined })
}

// defaults stay out of the address, a bare /leaderboard shows the remembered region
export function parseLeaderboardSearch(search: Record<string, unknown>): LeaderboardSearch {
  const board = parseBoardSearch(search)

  return {
    ...board,
    legend: parseLegend(search.legend, board.mode ?? defaultMode),
    page: parsePage(search.page, lastLeaderboardPage),
    found: parseRowKey(search.found),
  }
}

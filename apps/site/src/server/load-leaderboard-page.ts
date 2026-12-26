import { leaderboardOutputSchema } from '@brawltome/contracts'
import type { BoardMode, BoardRegion } from '../components/home/home-filters'
import type { BoardEntry } from '../components/leaderboard/board-row'
import type { BoardPage } from '../components/leaderboard/leaderboard-search'
import { readApi } from './api'
import { withLastSkins } from './last-skins'
import { readOptional } from './optional-read'

export type LeaderboardQuery = { mode: BoardMode; region: BoardRegion; page: number }

async function readLeaderboardPage({ mode, region, page }: LeaderboardQuery): Promise<BoardPage> {
  const description = `load leaderboard page ${page} for ${mode} ${region}`
  const board = await readApi(`/leaderboards/${mode}/${region}?page=${page}`, leaderboardOutputSchema, description)

  // a board that isn't published yet has nobody on it, same as an empty one
  if (board.status === 'unavailable') {
    return { entries: [], totalRows: 0, pageSize: board.pageSize, highGames: 0 }
  }

  const { totalRows, pageSize, highGames = 0 } = board
  const entries: BoardEntry[] = board.entries

  return { entries: await withLastSkins(entries), totalRows, pageSize, highGames }
}

// null on a failed read, so the page still shows its filters
export function loadLeaderboardPage(query: LeaderboardQuery): Promise<BoardPage | null> {
  return readOptional(() => readLeaderboardPage(query), null)
}

import type { BoardMode, BoardRegion } from '../components/home/home-filters'
import type { BoardEntry } from '../components/leaderboard/board-row'
import { loadLeaderboardPage } from './load-leaderboard-page'

const topPlayerCount = 5

// null on a failed read, so the rest of Home still shows
export async function loadTopPlayers(mode: BoardMode, region: BoardRegion): Promise<BoardEntry[] | null> {
  const board = await loadLeaderboardPage({ mode, region, page: 1 })

  return board?.entries.slice(0, topPlayerCount) ?? null
}

import type { BoardMode, BoardRegion } from '../components/home/home-filters'
import { pickRegion } from '../components/home/region-cookie'
import { loadLeaderboardPage } from './load-leaderboard-page'
import { loadLegendBoardPage } from './load-legend-board'

export type LeaderboardRequest = { mode: BoardMode; region?: BoardRegion; legend?: string; page: number }

// the region picked last time when the address names none
export async function leaderboardForVisitor(
  { mode, legend, page, region: askedRegion }: LeaderboardRequest,
  rememberedRegion: string | undefined,
) {
  const region = pickRegion(askedRegion, rememberedRegion)

  const board = await (legend
    ? loadLegendBoardPage({ legend, region }, page)
    : loadLeaderboardPage({ mode, region, page }))

  return { region, board }
}

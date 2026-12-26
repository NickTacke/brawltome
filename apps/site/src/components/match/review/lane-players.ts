import type { MatchInsights, Stock, SummaryPlayer } from '@brawltome/contracts'
import { playersInOrder } from '../places'

export type LanePlayer = { player: SummaryPlayer; stocks: Stock[] }

export function lanePlayersOf(insights: MatchInsights): LanePlayer[] {
  return playersInOrder(insights.summary).map((player) => ({
    player,
    stocks: insights.insights.players.find((entry) => entry.slot === player.slot)?.stocks ?? [],
  }))
}

export function startsSide(lanes: LanePlayer[], index: number): boolean {
  const lane = lanes[index]
  const above = lanes[index - 1]

  return lane !== undefined && above !== undefined && lane.player.side !== above.player.side
}

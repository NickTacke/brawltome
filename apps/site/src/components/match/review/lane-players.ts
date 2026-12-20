import type { MatchInsights, Stock, SummaryPlayer } from '@brawltome/contracts'

export type LanePlayer = { player: SummaryPlayer; stocks: Stock[] }

// by side, so teammates stand next to each other
export function comparePlayers(left: SummaryPlayer, right: SummaryPlayer): number {
  const byWinner = Number(right.isWinner) - Number(left.isWinner)

  return byWinner || left.side - right.side || left.slot - right.slot
}

export function lanePlayersOf(insights: MatchInsights): LanePlayer[] {
  const players = [...insights.summary.players].sort(comparePlayers)

  return players.map((player) => ({
    player,
    stocks: insights.insights.players.find((entry) => entry.slot === player.slot)?.stocks ?? [],
  }))
}

export function startsSide(lanes: LanePlayer[], index: number): boolean {
  const lane = lanes[index]
  const above = lanes[index - 1]

  return lane !== undefined && above !== undefined && lane.player.side !== above.player.side
}

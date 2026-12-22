import type { SeasonPicks } from '@brawltome/player'
import { gamesOf } from './pick-sample'

export type LegendWins = { players: number; games: number; winRate: number; winEdge: number; winEdgeMargin: number }

// covers 95 in 100 cases when nothing but chance is at work
export const confidenceFactor = 1.96

type WinSums = { players: number; games: number; wins: number; edge: number; squaredEdges: number }

// a legend's win rate says as much about who plays it. the edge compares each player with their own win rate over all
// their games, and players differ more than single games do, so the margin counts players
export function legendWins(players: SeasonPicks[]): Map<number, LegendWins> {
  const sumsByLegend = new Map<number, WinSums>()

  for (const player of players) {
    const usualWinRate = player.legends.reduce((total, { wins }) => total + wins, 0) / gamesOf(player)

    for (const { legendId, games, wins } of player.legends) {
      const sums = sumsByLegend.get(legendId) ?? { players: 0, games: 0, wins: 0, edge: 0, squaredEdges: 0 }
      const extraWins = wins - games * usualWinRate

      sumsByLegend.set(legendId, {
        players: sums.players + 1,
        games: sums.games + games,
        wins: sums.wins + wins,
        edge: sums.edge + extraWins,
        squaredEdges: sums.squaredEdges + extraWins * extraWins,
      })
    }
  }

  const entries = [...sumsByLegend].map(([legendId, { players, games, wins, edge, squaredEdges }]) => {
    const winEdgeMargin = (confidenceFactor * Math.sqrt(squaredEdges)) / games

    return [legendId, { players, games, winRate: wins / games, winEdge: edge / games, winEdgeMargin }] as const
  })

  return new Map(entries)
}

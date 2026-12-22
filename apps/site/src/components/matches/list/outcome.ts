import type { ListMatch } from '../matches-model'
import type { RowResult } from './match-row-model'
import { resultFor } from './match-row-model'

// null for a match someone else played, and for one that ended without a winner
export function outcomeFor(match: ListMatch, playerId: number | null): RowResult | null {
  const hasWinner = match.players.some((player) => player.isWinner)

  return hasWinner ? resultFor(match, playerId) : null
}

export function isWin(result: RowResult | null): boolean {
  return result?.kind === 'won' || (result?.kind === 'place' && result.place === 1)
}

export function isLoss(result: RowResult | null): boolean {
  return result?.kind === 'lost' || (result?.kind === 'place' && result.place > 1)
}

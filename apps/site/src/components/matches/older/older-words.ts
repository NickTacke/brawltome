import type { RowMatch, RowPlayer } from '../list/match-row-model'
import { sideOf } from '../list/match-row-model'

function sideCount(match: RowMatch, players: RowPlayer[]): number {
  return new Set(players.map((player) => sideOf(match, player))).size
}

// partners are named together, opponents who only share a wing of the line are listed
export function wordsOf(match: RowMatch, players: RowPlayer[]): { title: string; note: string } {
  const glue = sideCount(match, players) > 1 ? ', ' : ' & '

  return {
    title: players.map((player) => player.name).join(glue),
    note: players.map((player) => player.legendName).join(glue),
  }
}

// a free for all has no score between two sides. its winner stands first, so only a draw has to be said
export function freeForAllWord(match: RowMatch): string {
  const winners = match.players.filter((player) => player.isWinner)

  return sideCount(match, winners) === 1 ? 'FFA' : 'Draw'
}

import type { RowPlayer } from './match-row-model'

export function namesOf(players: RowPlayer[]): string {
  return players.map((player) => player.name).join(' & ')
}

export function legendsOf(players: RowPlayer[]): string {
  return players.map((player) => player.legendName).join(' & ')
}

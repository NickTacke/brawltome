import { formatGrouped } from '../player-format'

export function signed(change: number): string {
  if (change === 0) {
    return '±0'
  }

  return `${change > 0 ? '+' : '−'}${formatGrouped(Math.abs(change))}`
}

export function changeColour(change: number): string {
  if (change === 0) {
    return 'text-soft'
  }

  return change > 0 ? 'text-record-win' : 'text-record-loss'
}

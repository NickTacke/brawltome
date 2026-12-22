import type { GuildOrder } from './guild-board-search'

// every order keeps its number in the first column, except that average elo is always the last
export function numberColumns(order: GuildOrder): GuildOrder[] {
  return order === 'allTime' || order === 'xp'
    ? [order, 'lastWeek', 'averageElo']
    : ['lastWeek', 'allTime', 'averageElo']
}

// a narrow screen keeps the ranked number and one beside it, a phone only the ranked one
export function numberVisibility(column: GuildOrder, order: GuildOrder): string {
  if (column === order) {
    return ''
  }

  const isBesideRanked = column === 'averageElo' || (order === 'averageElo' && column === 'lastWeek')

  return isBesideRanked ? 'max-md:hidden' : 'max-2xl:hidden'
}

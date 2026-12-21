import { sum } from './ladder'

// everyone on the ladder has at least the first number
const groupStarts = [10, 20, 50, 100, 200] as const

export type GamesGroup = { label: string; share: number }

// takes the players by their number of games, so index 20 holds everyone on exactly 20 games
export function gamesGroups(playersByGames: readonly number[]): GamesGroup[] {
  const total = Math.max(sum(playersByGames), 1)

  return groupStarts.map((from, index) => {
    const next = groupStarts[index + 1]

    return {
      label: next === undefined ? `${from}+` : `${from}–${next - 1}`,
      share: sum(playersByGames.slice(from, next)) / total,
    }
  })
}
